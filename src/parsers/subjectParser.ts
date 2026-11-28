/**
 * Bangumi 条目概览主页 (`/subject/:id`) 解析层
 *
 * 职责与分层：
 * 1. `parseSubjectPage(doc)`：从原站 HTML Document 无损提取封面、双语标题、Infobox、简介、标签、
 *    1~10 分分布、个人收藏状态、本篇与 SP 章节、角色声优、关联作品、吐槽、长评与讨论版；
 * 2. `structureInfobox(...)`：将冗长扁平的 `#infobox` 智能拆解为三层结构：
 *    - `metaLine`（精炼规格眉题）
 *    - `coreCreators`（4~6 位灵魂主创直出）
 *    - `departments`（制作班底部门芯片云 + 带集数备注的人员列表，用于悬浮透视免 Ctrl+F）
 * 3. `parseFullEpisodeListPage(doc)`：解析长篇 `/subject/:id/ep` 全集列表；
 * 4. `buildSubjectFromPublicApi(...)`：当原站网页偶发 500 故障时，将官方 `api.bgm.tv/v0` 响应映射为一致的 `SubjectPageData`。
 */

import type {
  CharacterCard,
  CollectionState,
  EpisodeItem,
  EpStatus,
  InfoboxField,
  InterestType,
  RelationItem,
  ScoreBucket,
  StaffPersonEntry,
  StaffRoleGroup,
  StructuredInfobox,
  SubjectCategory,
  SubjectCollectionStats,
  SubjectComment,
  SubjectFriendRating,
  SubjectPageData,
  SubjectRecommendedIndex,
  SubjectReview,
  SubjectTopicRow,
  UserProfile,
  WatchingSubject,
} from '~/types/bangumi'
import {
  extractBgImageUrl,
  parseSubjectIdFromHref,
  upgradeAvatarUrl,
  upgradeCoverUrl,
} from '~/utils/url'
import { parseUserProfile } from './common'

const META_SPEC_LABELS = new Set([
  '中文名',
  '别名',
  '话数',
  '集数',
  '放送开始',
  '放送星期',
  '播放电视台',
  '其他电视台',
  '播放结束',
  '上映年度',
  '片长',
  '官方网站',
  '在线播放站点',
  'Copyright',
  'copyright',
  '开始',
  '结束',
  '发售日',
  '发行日期',
  '售价',
  '价格',
  '页数',
  '册数',
  '话数',
  'ISBN',
  'ISBN-13',
  'ASIN',
  'JAN',
  '碟片数量',
  '播放时长',
  '版本特性',
  '平台',
  '游戏类型',
  '游戏引擎',
  '游玩人数',
  '国家/地区',
  '语言',
  '频道',
  '电视网',
  '首播国家',
  '台湾名称',
  '港澳名称',
  '马新名称',
])

const CORE_ROLE_PRIORITY: Record<SubjectCategory, string[][]> = {
  anime: [
    ['原作'],
    ['总导演', '导演', '监督'],
    ['系列构成', '脚本', '编剧'],
    ['人物设定', '角色设计', '人物原案'],
    ['音乐'],
    ['动画制作', '制作'],
  ],
  book: [
    ['作者'],
    ['原作'],
    ['作画', '插图', '人物原案'],
    ['出版社'],
    ['连载杂志'],
  ],
  game: [
    ['开发', '制作'],
    ['发行'],
    ['导演', '监督', '游戏设计师'],
    ['剧本', '系列构成'],
    ['原画', '人物设定'],
    ['音乐'],
  ],
  music: [
    ['艺术家', '演唱'],
    ['作曲'],
    ['作词'],
    ['编曲'],
    ['厂牌', '录音'],
  ],
  real: [
    ['导演'],
    ['编剧', '原作'],
    ['主演'],
    ['配角'],
    ['音乐'],
    ['制作', '出品'],
  ],
  all: [
    ['原作', '作者'],
    ['导演', '监督', '开发'],
    ['脚本', '编剧'],
    ['人物设定'],
    ['音乐'],
    ['动画制作', '出版社', '发行'],
  ],
}

/**
 * 从单条 Infobox 字段（含 DOM 链接或纯文本顿号分隔）提取人员列表及括号附注（如集数 `1, 9`）
 */
export function extractPeopleFromInfoboxField(field: InfoboxField): StaffPersonEntry[] {
  const raw = field.value.trim()
  if (!raw)
    return []

  const linkMap = new Map<string, string>()
  for (const l of field.links) {
    if (l.text && l.href)
      linkMap.set(l.text.trim(), l.href)
  }

  // 按顿号、逗号、斜杠拆分，但保留圆括号/全角括号内部（如 `榎本柊斗(ep.4, 7)` 不会被中间逗号拆断）
  const tokens: string[] = []
  let depth = 0
  let buf = ''
  for (const ch of raw) {
    if (ch === '(' || ch === '（' || ch === '[' || ch === '【') {
      depth++
      buf += ch
    }
    else if (ch === ')' || ch === '）' || ch === ']' || ch === '】') {
      depth = Math.max(0, depth - 1)
      buf += ch
    }
    else if (depth === 0 && (ch === '、' || ch === '，' || ch === ';' || ch === '；')) {
      if (buf.trim())
        tokens.push(buf.trim())
      buf = ''
    }
    else {
      buf += ch
    }
  }
  if (buf.trim())
    tokens.push(buf.trim())

  const results: StaffPersonEntry[] = []
  for (const token of tokens) {
    // 匹配尾部括号备注，例如 `斋藤圭一郎 (1, 9)` 或 `藤本航己（第9话）`
    const noteMatch = token.match(/^(.*?)\s*[（(]([^（）()]+)[）)]\s*$/)
    const cleanName = (noteMatch ? noteMatch[1] : token).trim()
    const note = noteMatch ? noteMatch[2].trim() : ''
    if (!cleanName)
      continue
    const href = linkMap.get(cleanName) || linkMap.get(token) || ''
    results.push({ name: cleanName, href, note })
  }

  if (results.length === 0 && field.links.length > 0) {
    return field.links.map(l => ({ name: l.text, href: l.href, note: '' }))
  }

  return results
}

/**
 * 将扁平 Infobox 字段归类为「眉题规格 + 灵魂主创直出 + 制作班底职位透视云」
 */
export function structureInfobox(
  infobox: InfoboxField[],
  category: SubjectCategory,
  typeTag = '',
): StructuredInfobox {
  const metaSpecs: InfoboxField[] = []
  const staffCandidates: StaffRoleGroup[] = []

  for (const field of infobox) {
    if (META_SPEC_LABELS.has(field.label)) {
      if (field.label !== '中文名') {
        metaSpecs.push(field)
      }
      continue
    }

    const people = extractPeopleFromInfoboxField(field)
    if (people.length > 0) {
      // 合并同名职位（如某些条目有多行同职位）
      const existing = staffCandidates.find(g => g.role === field.label)
      if (existing) {
        for (const p of people) {
          if (!existing.people.some(ep => ep.name === p.name)) {
            existing.people.push(p)
          }
        }
      }
      else {
        staffCandidates.push({ role: field.label, people })
      }
    }
    else {
      metaSpecs.push(field)
    }
  }

  // 按类别挑选核心主创席位（最多 6 个），其余全部进入职位芯片透视云
  const priorityGroups = CORE_ROLE_PRIORITY[category] || CORE_ROLE_PRIORITY.all
  const coreCreators: StaffRoleGroup[] = []
  const usedCoreRoles = new Set<string>()

  for (const synonyms of priorityGroups) {
    const matched = staffCandidates.find(g => synonyms.includes(g.role) && !usedCoreRoles.has(g.role))
    if (matched) {
      coreCreators.push(matched)
      usedCoreRoles.add(matched.role)
    }
    if (coreCreators.length >= 6)
      break
  }

  // 若该条目没有匹配到预设主创（如特殊书籍/单曲），取前 4 个有人员字段兜底
  if (coreCreators.length === 0 && staffCandidates.length > 0) {
    for (const g of staffCandidates.slice(0, 4)) {
      coreCreators.push(g)
      usedCoreRoles.add(g.role)
    }
  }

  // 制作班底职位云保留所有职员分组（含核心职位也可查看完整附注，或优先展示其余部门）
  const departments: StaffRoleGroup[] = [
    ...staffCandidates.filter(g => !usedCoreRoles.has(g.role)),
    // 若某个核心职位人数 > 2（例如脚本 5 人、人物设定 3 人），也放入部门云方便完整查看
    ...staffCandidates.filter(g => usedCoreRoles.has(g.role) && g.people.length > 2),
  ]

  // 组装精炼眉题行：如 `TV · 2023年9月29日 · 28话 · MADHOUSE`
  const metaParts: string[] = []
  if (typeTag)
    metaParts.push(typeTag)

  const dateSpec = infobox.find(f => ['放送开始', '上映年度', '发售日', '发行日期', '开始'].includes(f.label))
  if (dateSpec?.value)
    metaParts.push(dateSpec.value)

  const countSpec = infobox.find(f => ['话数', '集数', '册数', '页数', '平台'].includes(f.label))
  if (countSpec?.value) {
    const v = countSpec.value
    if ((countSpec.label === '话数' || countSpec.label === '集数') && /^\d+$/.test(v))
      metaParts.push(`${v} 话`)
    else
      metaParts.push(v)
  }

  const studioGroup = staffCandidates.find(g => ['动画制作', '开发', '出版社', '厂牌', '制作'].includes(g.role))
  if (studioGroup?.people[0]?.name) {
    metaParts.push(studioGroup.people.slice(0, 2).map(p => p.name).join(' × '))
  }

  return {
    metaLine: metaParts.join(' · '),
    metaSpecs,
    coreCreators,
    departments,
  }
}

function detectSubjectCategory(doc: Document): SubjectCategory {
  const focusChl = doc.querySelector('#navMenuNeue a.focus, #headerNeue2 .focus.chl')
  const href = focusChl?.getAttribute('href') || ''
  if (href.includes('/book'))
    return 'book'
  if (href.includes('/music'))
    return 'music'
  if (href.includes('/game'))
    return 'game'
  if (href.includes('/real'))
    return 'real'
  const rankText = doc.querySelector('#panelInterestWrapper .global_score')?.textContent || ''
  if (/Book/i.test(rankText))
    return 'book'
  if (/Music/i.test(rankText))
    return 'music'
  if (/Game/i.test(rankText))
    return 'game'
  if (/Real/i.test(rankText))
    return 'real'
  return 'anime'
}

function parseCollectionBox(doc: Document): CollectionState {
  const form = doc.querySelector('#collectBoxForm')
  let interest: InterestType = ''
  const checkedInterest = form?.querySelector<HTMLInputElement>('input[name="interest"]:checked')
  if (checkedInterest?.value && ['1', '2', '3', '4', '5'].includes(checkedInterest.value)) {
    interest = checkedInterest.value as InterestType
  }
  else {
    const html = doc.documentElement?.innerHTML || ''
    const m = html.match(/var\s+INTEREST_TYPE\s*=\s*(\d+)/)
    if (m && ['1', '2', '3', '4', '5'].includes(m[1])) {
      interest = m[1] as InterestType
    }
  }

  const checkedRating = form?.querySelector<HTMLInputElement>('input[name="rating"]:checked')
  let rating = checkedRating ? (Number.parseInt(checkedRating.value, 10) || 0) : 0
  if (!rating) {
    const myStars = doc.querySelector('#SecTab .starlight, .interest_now .starlight')
    const cls = myStars?.className || ''
    const sm = cls.match(/stars(\d+)/)
    if (sm)
      rating = Number.parseInt(sm[1], 10) || 0
  }

  const tags = form?.querySelector<HTMLInputElement>('#tags, input[name="tags"]')?.value?.trim() || ''
  const comment = (
    form?.querySelector<HTMLTextAreaElement>('#comment, textarea[name="comment"]')?.value
    || doc.querySelector('#SecTab .interest_now p.comment')?.textContent
    || ''
  ).trim()
  const privacy = Boolean(form?.querySelector<HTMLInputElement>('#privacy, input[name="privacy"]')?.checked)

  return {
    interest,
    rating,
    tags,
    comment,
    privacy,
  }
}

function parseSubjectEpisodes(doc: Document): EpisodeItem[] {
  const episodes: EpisodeItem[] = []
  let currentCat = '本篇'

  doc.querySelectorAll('ul.prg_list > li').forEach((li) => {
    if (li.classList.contains('subtitle')) {
      currentCat = (li.textContent || '').trim() || 'SP'
      return
    }
    const a = li.querySelector<HTMLAnchorElement>('a[id^="prg_"]')
    if (!a)
      return

    const id = (a.getAttribute('id') || '').replace(/^prg_/, '')
    const code = (a.textContent || '').trim()
    const sortMatch = code.match(/(\d+(?:\.\d+)?)/)
    const sort = sortMatch ? Number.parseFloat(sortMatch[1]) : episodes.length + 1

    let status: EpStatus = 'air'
    if (a.classList.contains('epBtnWatched'))
      status = 'watched'
    else if (a.classList.contains('epBtnQueue'))
      status = 'queue'
    else if (a.classList.contains('epBtnDrop') || a.classList.contains('epBtnDropped'))
      status = 'drop'
    else if (a.classList.contains('epBtnNA'))
      status = 'na'

    const rawTitle = (a.getAttribute('title') || '').trim()
    const titleJp = rawTitle.replace(/^ep\.\S+\s*/i, '').trim()

    let titleCn = ''
    let airDate = ''
    let duration = ''
    let comments = 0
    const popup = doc.getElementById(`prginfo_${id}`)
    if (popup) {
      const html = popup.innerHTML
      const cnM = html.match(/中文标题:\s*([^<\n]+)/)
      if (cnM)
        titleCn = cnM[1].trim()
      const airM = html.match(/首播:\s*([^<\n]+)/)
      if (airM)
        airDate = airM[1].trim()
      const durM = html.match(/时长:\s*([^<\n]+)/)
      if (durM)
        duration = durM[1].trim()
      const cmtM = popup.textContent?.match(/\(\+(\d+)\)/)
      if (cmtM)
        comments = Number.parseInt(cmtM[1], 10) || 0
    }

    episodes.push({
      id,
      sort,
      code,
      cat: currentCat,
      titleJp: titleJp || rawTitle,
      titleCn,
      airDate,
      duration,
      comments,
      status,
      url: a.getAttribute('href') || `/ep/${id}`,
    })
  })

  return episodes
}

/**
 * 解析长篇全量章节页 (`/subject/:id/ep`) HTML
 */
export function parseFullEpisodeListPage(doc: Document): EpisodeItem[] {
  const ul = doc.querySelector('ul.line_list')
  if (!ul)
    return []
  const list: EpisodeItem[] = []
  let currentCat = '本篇'
  let idx = 0

  Array.from(ul.children).forEach((li) => {
    if (li.classList.contains('cat')) {
      currentCat = (li.textContent || '').trim() || '其他'
      return
    }
    if (!li.classList.contains('line_odd') && !li.classList.contains('line_even'))
      return
    const a = li.querySelector<HTMLAnchorElement>('h6 a[href^="/ep/"]')
    if (!a)
      return
    const m = (a.getAttribute('href') || '').match(/\/ep\/(\d+)/)
    if (!m)
      return
    const id = m[1]
    const rawText = (a.textContent || '').trim()

    let code = String(idx + 1).padStart(2, '0')
    let sort = idx + 1
    let titleJp = rawText
    const prefixM = rawText.match(/^([A-Za-z]*\d+(?:\.\d+)?)\.(.*)$/)
    if (prefixM) {
      code = prefixM[1].length === 1 ? `0${prefixM[1]}` : prefixM[1]
      titleJp = prefixM[2].trim()
      const numM = prefixM[1].match(/(\d+(?:\.\d+)?)/)
      if (numM)
        sort = Number.parseFloat(numM[1])
    }

    const tipSpan = li.querySelector('h6 span.tip')
    const titleCn = tipSpan ? (tipSpan.textContent || '').replace(/^\s*\/\s*/, '').trim() : ''

    let status: EpStatus = 'air'
    if (li.querySelector('.statusWatched'))
      status = 'watched'
    else if (li.querySelector('.statusQueue'))
      status = 'queue'
    else if (li.querySelector('.statusDrop'))
      status = 'drop'
    else if (li.querySelector('span.epAirStatus span.NA'))
      status = 'na'

    let comments = 0
    const cmtM = li.innerHTML.match(/(?:讨论:\+?|\(\+)(\d+)/)
    if (cmtM)
      comments = Number.parseInt(cmtM[1], 10) || 0

    let airDate = ''
    const greyText = li.querySelector('small.grey')?.textContent || ''
    const dateM = greyText.match(/首播:([^\s/]+)/)
    if (dateM)
      airDate = dateM[1].trim()

    idx++
    list.push({
      id,
      sort,
      code,
      cat: currentCat,
      titleJp: titleJp || rawText,
      titleCn,
      airDate,
      duration: '',
      comments,
      status,
      url: `/ep/${id}`,
    })
  })

  return list
}

/**
 * 解析条目页或 `/subject/:id/comments` 子页中的吐槽箱列表 (`#comment_box > div.item`)
 */
export function parseSubjectComments(doc: Document, idPrefix = 'cmt'): SubjectComment[] {
  const comments: SubjectComment[] = []
  doc.querySelectorAll('#comment_box > div.item').forEach((div, idx) => {
    const userA = div.querySelector<HTMLAnchorElement>('.text > a.l[href^="/user/"]')
    const avatarSpan = div.querySelector<HTMLElement>('.avatarNeue')
    const starSpan = div.querySelector('.starlight')
    const starM = (starSpan?.className || '').match(/stars(\d+)/)
    const greys = Array.from(div.querySelectorAll('.text > small.grey')).map(s => (s.textContent || '').trim())
    const statusText = greys[0] || ''
    const time = (greys[1] || '').replace(/^@\s*/, '').trim()
    const content = (div.querySelector('p.comment')?.textContent || '').trim()
    const uid = div.getAttribute('data-item-user') || userA?.getAttribute('href')?.split('/').pop() || ''

    if (content) {
      comments.push({
        id: uid ? `${idPrefix}_${uid}_${idx}` : `${idPrefix}_${idx}`,
        user: {
          id: uid,
          name: (userA?.textContent || '').trim() || '用户',
          avatar: upgradeAvatarUrl(extractBgImageUrl(avatarSpan?.getAttribute('style'))),
          url: userA?.getAttribute('href') || '',
        },
        stars: starM ? Number.parseInt(starM[1], 10) : 0,
        statusText,
        time,
        content,
      })
    }
  })
  return comments
}

export function parseSubjectPage(doc: Document, fallbackId = ''): SubjectPageData {
  const user = parseUserProfile(doc)
  const h1Link = doc.querySelector<HTMLAnchorElement>('#headerSubject h1.nameSingle > a')
  const id = fallbackId || parseSubjectIdFromHref(h1Link?.getAttribute('href')) || ''

  const titleJp = (h1Link?.textContent || '').trim()
  let titleCn = (h1Link?.getAttribute('title') || '').trim()
  const typeTag = (doc.querySelector('#headerSubject h1.nameSingle small.grey')?.textContent || '').trim()
  const category = detectSubjectCategory(doc)

  // 封面
  const coverLink = doc.querySelector<HTMLAnchorElement>('#bangumiInfo .infobox a[href*="pic/cover"]')
  const coverImg = doc.querySelector<HTMLImageElement>('#bangumiInfo .infobox img.cover')
  const cover = upgradeCoverUrl(coverLink?.getAttribute('href') || coverImg?.getAttribute('src'), 'l')

  // Infobox 字段（兼容普通 li 与折叠在 sub_container 内的 li）
  const infobox: InfoboxField[] = []
  doc.querySelectorAll('#infobox li').forEach((li) => {
    if (li.classList.contains('sub_container') || li.classList.contains('sub_group'))
      return
    const tipEl = li.querySelector(':scope > span.tip') || li.querySelector('span.tip')
    if (!tipEl)
      return
    const label = (tipEl.textContent || '').replace(/[:：]\s*$/, '').trim()
    const fullText = (li.textContent || '').trim()
    const value = fullText.slice((tipEl.textContent || '').length).trim()
    if (label === '中文名' && value && !titleCn) {
      titleCn = value
    }
    const links = Array.from(li.querySelectorAll<HTMLAnchorElement>('a')).map(a => ({
      text: (a.textContent || '').trim(),
      href: a.getAttribute('href') || '',
    })).filter(l => l.text)

    if (label && value) {
      infobox.push({ label, value, links })
    }
  })

  if (!titleCn)
    titleCn = titleJp

  const structuredInfobox = structureInfobox(infobox, category, typeTag)

  // 剧情简介
  const summaryEl = doc.querySelector('#subject_summary')
  const summary = summaryEl
    ? summaryEl.innerHTML
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<[^>]+>/g, '')
        .replace(/&quot;/g, '"')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/\n{3,}/g, '\n\n')
        .trim()
    : ''

  // 公共标签
  const tags: SubjectPageData['tags'] = []
  doc.querySelectorAll('.subject_tag_section .inner > a').forEach((a) => {
    const name = (a.querySelector('span')?.textContent || '').trim()
    const count = Number.parseInt(a.querySelector('small')?.textContent || '0', 10) || 0
    if (name) {
      tags.push({
        name,
        count,
        url: a.getAttribute('href') || '',
      })
    }
  })

  // 综合评分与 1~10 分直方图
  const scoreNum = Number.parseFloat(doc.querySelector('.global_score span.number')?.textContent || '0') || 0
  const votesNum = Number.parseInt(doc.querySelector('#ChartWarpper span[property="v:votes"]')?.textContent || '0', 10) || 0
  const rankRaw = doc.querySelector('.global_score small.alarm')?.textContent || ''
  const rankMatch = rankRaw.match(/#(\d+)/)
  const rank = rankMatch ? Number.parseInt(rankMatch[1], 10) : null
  const scoreLabel = (doc.querySelector('.global_score span.description')?.textContent || '').trim()

  // 好友评分（登录态 .frdScore）
  let friendRating: SubjectFriendRating | null = null
  const frdEl = doc.querySelector<HTMLElement>('.frdScore')
  if (frdEl) {
    const frdScoreNum = Number.parseFloat(frdEl.querySelector('.num')?.textContent || '0') || 0
    if (frdScoreNum > 0) {
      const frdLink = frdEl.querySelector<HTMLAnchorElement>('a.l')
      friendRating = {
        score: frdScoreNum,
        label: (frdEl.querySelector('.desc')?.textContent || '').trim(),
        countText: (frdLink?.textContent || '').trim(),
        href: frdLink?.getAttribute('href') || `/subject/${id}/collections?filter=friends`,
      }
    }
  }

  const buckets: ScoreBucket[] = []
  let maxBucketCount = 1
  const rawBuckets: Array<{ score: number, count: number }> = []
  doc.querySelectorAll('#ChartWarpper ul.horizontalChart > li').forEach((li) => {
    const sc = Number.parseInt(li.querySelector('.label')?.textContent || '0', 10)
    const cntText = li.querySelector('.count')?.textContent || ''
    const cm = cntText.match(/(\d+)/)
    const count = cm ? Number.parseInt(cm[1], 10) : 0
    if (sc >= 1 && sc <= 10) {
      if (count > maxBucketCount)
        maxBucketCount = count
      rawBuckets.push({ score: sc, count })
    }
  })
  rawBuckets.forEach((b) => {
    buckets.push({
      score: b.score,
      count: b.count,
      percent: Math.round((b.count / maxBucketCount) * 1000) / 10,
    })
  })

  const collection = parseCollectionBox(doc)
  const episodes = parseSubjectEpisodes(doc)

  const epInfoField = infobox.find(f => f.label === '话数')
  const declaredTotal = epInfoField ? (Number.parseInt(epInfoField.value, 10) || 0) : 0
  const mainEpCount = episodes.filter(e => e.cat === '本篇').length
  const hasMoreEpsOnSubpage = Boolean(
    (declaredTotal > 0 && mainEpCount > 0 && declaredTotal > mainEpCount)
    || mainEpCount >= 90,
  )

  // 角色与声优
  const characters: CharacterCard[] = []
  doc.querySelectorAll('#browserItemList > li.item').forEach((li) => {
    const crtA = li.querySelector<HTMLAnchorElement>('a[href^="/character/"]')
    if (!crtA)
      return
    const crtId = (crtA.getAttribute('href') || '').split('/').pop() || ''
    const nameCn = (crtA.getAttribute('title') || '').trim()
    const name = (li.querySelector('p.title a')?.textContent || '').trim()
    const avatarSpan = li.querySelector<HTMLElement>('.avatarNeue')
    const avatarRaw = extractBgImageUrl(avatarSpan?.getAttribute('style'))
      .replace(/\/pic\/crt\/(?:s|g)\//, '/pic/crt/m/')
    const role = (li.querySelector('.badge_job_tip')?.textContent || '').trim()
    const commentCount = (li.querySelector('.jobs small.primary')?.textContent || '').trim()
    const cvP = li.querySelector('p.badge_actor[attr-rlt-primary="1"], p.badge_actor')
    const cvA = cvP?.querySelector<HTMLAnchorElement>('a[href^="/person/"]')

    characters.push({
      id: crtId,
      name: name || nameCn,
      nameCn: nameCn || name,
      role,
      avatar: avatarRaw.startsWith('//') ? `https:${avatarRaw}` : avatarRaw,
      cvName: (cvA?.textContent || '').trim(),
      cvUrl: cvA?.getAttribute('href') || '',
      commentCount,
    })
  })

  // 关联条目
  const relations: RelationItem[] = []
  let lastRelType = '关联'
  doc.querySelectorAll('.subject_section ul.browserCoverMedium > li').forEach((li) => {
    const subText = (li.querySelector('span.sub')?.textContent || '').trim()
    if (subText)
      lastRelType = subText
    const titleA = li.querySelector<HTMLAnchorElement>('a.title[href^="/subject/"]')
    const avatarA = li.querySelector<HTMLAnchorElement>('a.avatar[href^="/subject/"]')
    const sid = parseSubjectIdFromHref(titleA?.getAttribute('href') || avatarA?.getAttribute('href'))
    if (!sid)
      return
    const coverSpan = li.querySelector<HTMLElement>('.coverNeue')
    relations.push({
      id: sid,
      relation: lastRelType,
      title: (titleA?.textContent || '').trim(),
      titleCn: (avatarA?.getAttribute('title') || '').trim(),
      cover: upgradeCoverUrl(extractBgImageUrl(coverSpan?.getAttribute('style'))),
    })
  })

  // 吐槽箱 (#comment_box)
  const comments = parseSubjectComments(doc)

  // 长评 (#entry_list)
  const reviews: SubjectReview[] = []
  doc.querySelectorAll('#entry_list > div.item').forEach((div, idx) => {
    const titleA = div.querySelector<HTMLAnchorElement>('h2.title a')
    if (!titleA)
      return
    const img = div.querySelector<HTMLImageElement>('p.cover img')
    const authorA = div.querySelector<HTMLAnchorElement>('.time a[href^="/user/"]')
    const replyA = div.querySelector<HTMLAnchorElement>('.time a[href^="/blog/"]')
    const rawTimeText = (div.querySelector('.time')?.textContent || '').replace(/\s+/g, ' ').trim()
    const timeParts = rawTimeText.split('·').map(s => s.trim())

    reviews.push({
      id: `rev_${idx}`,
      title: (titleA.textContent || '').trim(),
      url: titleA.getAttribute('href') || '',
      excerpt: (div.querySelector('.content')?.textContent || '').replace(/\s+/g, ' ').trim(),
      authorName: (authorA?.textContent || '').trim(),
      authorUrl: authorA?.getAttribute('href') || '',
      avatar: upgradeAvatarUrl(img?.getAttribute('src')),
      time: timeParts[1] || '',
      replies: (replyA?.textContent || '').trim(),
    })
  })

  // 讨论版 (table.topic_list)
  const boardTopics: SubjectTopicRow[] = []
  doc.querySelectorAll('table.topic_list tbody > tr').forEach((tr) => {
    const tds = tr.querySelectorAll('td')
    if (tds.length < 4)
      return
    const titleA = tds[0].querySelector<HTMLAnchorElement>('a')
    if (!titleA)
      return
    const authorA = tds[1].querySelector<HTMLAnchorElement>('a')
    boardTopics.push({
      title: (titleA.textContent || '').trim(),
      url: titleA.getAttribute('href') || '',
      authorName: (authorA?.textContent || '').trim(),
      authorUrl: authorA?.getAttribute('href') || '',
      replies: (tds[2].textContent || '').trim(),
      date: (tds[3].textContent || '').trim(),
    })
  })

  // 全站五态收藏人数统计 (#subjectPanelCollect .tip_i)
  const collectionStats: SubjectCollectionStats = {
    wish: 0,
    collect: 0,
    doing: 0,
    onHold: 0,
    dropped: 0,
  }
  doc.querySelectorAll<HTMLAnchorElement>('#subjectPanelCollect .tip_i a').forEach((a) => {
    const href = a.getAttribute('href') || ''
    const numMatch = (a.textContent || '').match(/(\d+)/)
    const count = numMatch ? Number.parseInt(numMatch[1], 10) : 0
    if (href.endsWith('/wishes'))
      collectionStats.wish = count
    else if (href.endsWith('/collections'))
      collectionStats.collect = count
    else if (href.endsWith('/doings'))
      collectionStats.doing = count
    else if (href.endsWith('/on_hold'))
      collectionStats.onHold = count
    else if (href.endsWith('/dropped'))
      collectionStats.dropped = count
  })

  // 谁看这部作品
  const whoWatches: SubjectPageData['whoWatches'] = []
  doc.querySelectorAll('#subjectPanelCollect ul.groupsLine > li').forEach((li) => {
    const nameA = li.querySelector<HTMLAnchorElement>('.innerWithAvatar a')
    const avatarSpan = li.querySelector<HTMLElement>('.avatarNeue')
    const starEl = li.querySelector<HTMLElement>('.starlight')
    const starMatch = (starEl?.className || '').match(/stars(\d+)/)
    const stars = starMatch ? Number.parseInt(starMatch[1], 10) : 0
    whoWatches.push({
      name: (nameA?.textContent || '').trim(),
      url: nameA?.getAttribute('href') || '',
      avatar: upgradeAvatarUrl(extractBgImageUrl(avatarSpan?.getAttribute('style'))),
      status: (li.querySelector('small.grey')?.textContent || '').trim(),
      stars: stars || undefined,
    })
  })

  // 推荐本条目的目录 (#subjectPanelIndex)
  const recommendedIndices: SubjectRecommendedIndex[] = []
  doc.querySelectorAll('#subjectPanelIndex ul.groupsLine > li').forEach((li, idx) => {
    const indexA = li.querySelector<HTMLAnchorElement>('.innerWithAvatar > a[href^="/index/"]')
    if (!indexA)
      return
    const authorA = li.querySelector<HTMLAnchorElement>('small.grey a[href^="/user/"]')
      || li.querySelector<HTMLAnchorElement>('a.avatar[href^="/user/"]')
    const avatarSpan = li.querySelector<HTMLElement>('.avatarNeue')
    const href = indexA.getAttribute('href') || ''
    const idMatch = href.match(/\/index\/(\d+)/)
    recommendedIndices.push({
      id: idMatch ? idMatch[1] : `idx_${idx}`,
      title: (indexA.textContent || '').trim(),
      url: href,
      authorName: (authorA?.textContent || '').trim(),
      authorUrl: authorA?.getAttribute('href') || '',
      avatar: upgradeAvatarUrl(extractBgImageUrl(avatarSpan?.getAttribute('style'))),
    })
  })

  // 原站深度子栏目链接
  const subNavLinks: Array<{ label: string, href: string }> = []
  doc.querySelectorAll('#headerSubject .subjectNav ul.navTabs > li > a').forEach((a) => {
    const label = (a.textContent || '').trim()
    const href = a.getAttribute('href') || ''
    if (label && href && label !== '概览') {
      subNavLinks.push({ label, href })
    }
  })

  return {
    id,
    titleCn,
    titleJp,
    typeTag,
    category,
    cover,
    summary,
    infobox,
    structuredInfobox,
    tags,
    rating: {
      score: scoreNum,
      totalVotes: votesNum,
      rank,
      label: scoreLabel,
      buckets,
    },
    friendRating,
    collection,
    collectionStats,
    episodes,
    hasMoreEpsOnSubpage,
    characters,
    relations,
    comments,
    reviews,
    boardTopics,
    whoWatches,
    recommendedIndices,
    subNavLinks,
    user,
  }
}

/**
 * 容灾转换器：将官方 `api.bgm.tv/v0/subjects/:id` 数据簇转换为统一的 `SubjectPageData`
 * 当原站 PHP `/subject/:id` 偶发 500 时自动启用，并与首页已解析出的个人进度无损合并。
 */
export function buildSubjectFromPublicApi(
  subjectId: string,
  bundle: {
    subject: any
    persons?: any[]
    characters?: any[]
    relations?: any[]
    episodes?: any[]
  },
  fallbackUser: UserProfile,
  watchingTwin?: WatchingSubject,
): SubjectPageData {
  const s = bundle.subject || {}
  const catMap: Record<number, SubjectCategory> = {
    1: 'book',
    2: 'anime',
    3: 'music',
    4: 'game',
    6: 'real',
  }
  const category: SubjectCategory = catMap[Number(s.type)] || watchingTwin?.type || 'anime'
  const typeTag = String(s.platform || '').trim()

  // 合并 API infobox 与 persons 关联链接
  const personLinkByRoleAndName = new Map<string, { href: string, eps: string }>()
  for (const p of bundle.persons || []) {
    if (p?.name && p?.id) {
      personLinkByRoleAndName.set(`${p.relation}::${p.name}`, {
        href: `/person/${p.id}`,
        eps: String(p.eps || '').trim(),
      })
      personLinkByRoleAndName.set(p.name, {
        href: `/person/${p.id}`,
        eps: String(p.eps || '').trim(),
      })
    }
  }

  const infobox: InfoboxField[] = []
  for (const rawItem of s.infobox || []) {
    const label = String(rawItem?.key || '').trim()
    if (!label)
      continue
    let valStr = ''
    if (Array.isArray(rawItem.value)) {
      valStr = rawItem.value.map((x: any) => x?.v ?? x?.k ?? '').filter(Boolean).join('、')
    }
    else {
      valStr = String(rawItem.value ?? '').trim()
    }
    if (!valStr)
      continue

    const links: Array<{ text: string, href: string }> = []
    for (const part of valStr.split(/[、，]/)) {
      const clean = part.replace(/\s*[（(][^（）()]*[）)]\s*$/, '').trim()
      const hit = personLinkByRoleAndName.get(`${label}::${clean}`) || personLinkByRoleAndName.get(clean)
      if (hit?.href) {
        links.push({ text: clean, href: hit.href })
      }
    }
    infobox.push({ label, value: valStr, links })
  }

  // 补充 API persons 中有但 infobox 未展开的职位
  for (const p of bundle.persons || []) {
    if (!p?.relation || !p?.name)
      continue
    const existing = infobox.find(f => f.label === p.relation)
    const displayPiece = p.eps ? `${p.name}(${p.eps})` : p.name
    if (!existing) {
      infobox.push({
        label: p.relation,
        value: displayPiece,
        links: p.id ? [{ text: p.name, href: `/person/${p.id}` }] : [],
      })
    }
  }

  const structuredInfobox = structureInfobox(infobox, category, typeTag)

  // 评分分布 10..1
  const countObj = s.rating?.count || {}
  let maxCnt = 1
  const rawBuckets: Array<{ score: number, count: number }> = []
  for (let sc = 10; sc >= 1; sc--) {
    const c = Number(countObj[String(sc)] || 0)
    if (c > maxCnt)
      maxCnt = c
    rawBuckets.push({ score: sc, count: c })
  }
  const buckets: ScoreBucket[] = rawBuckets.map(b => ({
    score: b.score,
    count: b.count,
    percent: Math.round((b.count / maxCnt) * 1000) / 10,
  }))

  // 章节：优先复用首页已有的带看过状态格子，否则用 API 章节列表
  let episodes: EpisodeItem[] = []
  if (watchingTwin && watchingTwin.episodes.length > 0) {
    episodes = watchingTwin.episodes.map(e => ({ ...e }))
  }
  else if (Array.isArray(bundle.episodes)) {
    const epCatMap: Record<number, string> = { 0: '本篇', 1: 'SP', 2: 'OP', 3: 'ED' }
    episodes = bundle.episodes.map((ep: any, idx: number) => {
      const sortNum = Number(ep.ep ?? ep.sort ?? idx + 1)
      const code = Number.isInteger(sortNum) && sortNum < 10 ? `0${sortNum}` : String(sortNum)
      const watchedByCount = watchingTwin ? idx < watchingTwin.watchedCount : false
      return {
        id: String(ep.id),
        sort: Number(ep.sort ?? idx + 1),
        code,
        cat: epCatMap[Number(ep.type)] || '本篇',
        titleJp: String(ep.name || ''),
        titleCn: String(ep.name_cn || ''),
        airDate: String(ep.airdate || ''),
        duration: String(ep.duration || ''),
        comments: Number(ep.comment || 0),
        status: watchedByCount ? 'watched' : 'air',
        url: `/ep/${ep.id}`,
      }
    })
  }

  const characters: CharacterCard[] = (bundle.characters || []).slice(0, 18).map((c: any) => {
    const actor = Array.isArray(c.actors) ? c.actors[0] : null
    return {
      id: String(c.id),
      name: String(c.name || ''),
      nameCn: String(c.name_cn || c.name || ''),
      role: String(c.relation || ''),
      avatar: upgradeAvatarUrl(c.images?.medium || c.images?.grid || ''),
      cvName: String(actor?.name || ''),
      cvUrl: actor?.id ? `/person/${actor.id}` : '',
      commentCount: '',
    }
  })

  const relations: RelationItem[] = (bundle.relations || []).map((r: any) => ({
    id: String(r.id),
    relation: String(r.relation || '关联'),
    title: String(r.name || ''),
    titleCn: String(r.name_cn || ''),
    cover: upgradeCoverUrl(r.images?.common || r.images?.large || ''),
  }))

  return {
    id: String(s.id || subjectId),
    titleCn: String(s.name_cn || s.name || watchingTwin?.title || `#${subjectId}`),
    titleJp: String(s.name || watchingTwin?.titleJp || ''),
    typeTag,
    category,
    cover: upgradeCoverUrl(s.images?.large || s.images?.common || watchingTwin?.cover || ''),
    summary: String(s.summary || '').trim(),
    infobox,
    structuredInfobox,
    tags: (s.tags || []).slice(0, 24).map((t: any) => ({
      name: String(t.name || ''),
      count: Number(t.count || 0),
      url: `/anime/tag/${encodeURIComponent(String(t.name || ''))}`,
    })),
    rating: {
      score: Number(s.rating?.score || 0),
      totalVotes: Number(s.rating?.total || 0),
      rank: s.rating?.rank ? Number(s.rating.rank) : null,
      label: '',
      buckets,
    },
    friendRating: null,
    collection: {
      interest: watchingTwin ? '3' : '',
      rating: 0,
      tags: '',
      comment: '',
      privacy: false,
    },
    collectionStats: {
      wish: Number(s.collection?.wish || 0),
      collect: Number(s.collection?.collect || 0),
      doing: Number(s.collection?.doing || 0),
      onHold: Number(s.collection?.on_hold || 0),
      dropped: Number(s.collection?.dropped || 0),
    },
    episodes,
    hasMoreEpsOnSubpage: Boolean(s.total_episodes && episodes.length > 0 && s.total_episodes > episodes.length),
    characters,
    relations,
    comments: [],
    reviews: [],
    boardTopics: [],
    whoWatches: [],
    recommendedIndices: [],
    subNavLinks: [
      { label: '章节', href: `/subject/${subjectId}/ep` },
      { label: '角色', href: `/subject/${subjectId}/characters` },
      { label: '制作人员', href: `/subject/${subjectId}/persons` },
      { label: '吐槽', href: `/subject/${subjectId}/comments` },
      { label: '讨论版', href: `/subject/${subjectId}/board` },
    ],
    user: fallbackUser,
  }
}
