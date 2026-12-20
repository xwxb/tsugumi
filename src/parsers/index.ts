/**
 * Tsugumi 解析层统一出口（Pure Bangumi DOM / API Parsers）
 *
 * 本目录下所有模块均为无副作用纯函数，不依赖任何 UI 组件或状态库：
 * - `parseUserProfile(doc)` -> 当前登录用户与安全令牌 `gh`
 * - `parseHomePage(doc)` -> 首页追番列表、每日放送、好友动态、小组/条目讨论流、频道精选
 * - `parseSubjectPage(doc, id)` -> 条目页全量结构化档案（含主创与制作班底芯片云拆解）
 * - `parseBrowserPage(doc, url)` -> 五大频道排行/分类索引、标签浏览、标签云及全站条目/人物搜索
 * - `parseFullEpisodeListPage(doc)` -> 长篇条目 `/subject/:id/ep` 全集列表
 * - `parseUserTimelinePage(doc, user)` -> 个人时间线 `/user/:uid/timeline`
 * - `buildSubjectFromPublicApi(...)` -> 官方 v0 API 容灾映射器
 */

export { parseBrowserPage } from './browserParser'
export { parseChannelPage } from './channelParser'
export { parseUserProfile } from './common'
export { parseFeatured, parseHomePage } from './homeParser'
export { parseMonoPage } from './monoParser'
export { parseMonoPortalPage } from './monoPortalParser'
export { parseRakuenPage } from './rakuenParser'
export {
  buildSubjectFromPublicApi,
  extractPeopleFromInfoboxField,
  parseFullEpisodeListPage,
  parseSubjectComments,
  parseSubjectPage,
  structureInfobox,
} from './subjectParser'
export { parseTimelineStatusReplies, parseUserTimelinePage } from './timelineParser'
export {
  BANGUMI_LIKE_REACTIONS,
  buildBangumiLikeHref,
  normalizeLikeReactionsForPost,
  parseCommentFloors,
  parseLikesMapFromHtml,
  parseReplyFormState,
  parseTopicPage,
  sanitizeRichHtml,
} from './topicParser'
export { parseUserPage } from './userParser'
