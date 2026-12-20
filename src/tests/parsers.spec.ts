import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createPinia, setActivePinia } from 'pinia'
import { describe, expect, it } from 'vitest'
import {
  normalizeLikeReactionsForPost,
  parseBrowserPage,
  parseChannelPage,
  parseFullEpisodeListPage,
  parseHomePage,
  parseMonoPage,
  parseMonoPortalPage,
  parseRakuenPage,
  parseSubjectPage,
  parseTopicPage,
  parseUserPage,
  parseUserProfile,
  parseTimelineStatusReplies,
  parseUserTimelinePage,
  sanitizeRichHtml,
} from '~/parsers'
import { useTsugumiStore } from '~/stores/tsugumiStore'
import { isBangumiHost, matchTsugumiRoute, toLocalBangumiPath, upgradeCoverUrl } from '~/utils/url'
import {
  createDefaultInstalledWidgets,
  getWidgetManifest,
  normalizeInstalledWidgets,
} from '~/widgets/registry'

describe('Tsugumi URL & Route Matcher', () => {
  it('matches Home, Subject, P1 Browser, P2 Mono, P3 Topic/Blog, and User routes while excluding edit/unhandled routes', () => {
    expect(matchTsugumiRoute('/')).toEqual({ view: 'home' })
    expect(matchTsugumiRoute('/subject/400602')).toEqual({ view: 'subject', subjectId: '400602' })
    expect(matchTsugumiRoute('/subject/400602/')).toEqual({ view: 'subject', subjectId: '400602' })
    expect(matchTsugumiRoute('/book/browser', '?sort=rank')).toEqual({ view: 'browser', fullUrl: '/book/browser?sort=rank' })
    expect(matchTsugumiRoute('/anime/tag/%E5%85%AC%E8%B7%AF%E7%89%87', '?sort=rank')).toEqual({
      view: 'browser',
      fullUrl: '/anime/tag/%E5%85%AC%E8%B7%AF%E7%89%87?sort=rank',
    })
    expect(matchTsugumiRoute('/subject_search/%E8%8A%99%E8%8E%89%E8%8E%B2', '?cat=all')).toEqual({
      view: 'browser',
      fullUrl: '/subject_search/%E8%8A%99%E8%8E%89%E8%8E%B2?cat=all',
    })
    expect(matchTsugumiRoute('/mono_search/%E6%96%8B%E8%97%A4', '?cat=prsn')).toEqual({
      view: 'browser',
      fullUrl: '/mono_search/%E6%96%8B%E8%97%A4?cat=prsn',
    })

    // P2：角色与现实人物及子栏目匹配，排除编辑页/单张照片页
    expect(matchTsugumiRoute('/character/86246')).toEqual({
      view: 'mono',
      kind: 'character',
      id: '86246',
      fullUrl: '/character/86246',
    })
    expect(matchTsugumiRoute('/person/7575/works/voice/anime', '?page=2')).toEqual({
      view: 'mono',
      kind: 'person',
      id: '7575',
      fullUrl: '/person/7575/works/voice/anime?page=2',
    })
    expect(matchTsugumiRoute('/person/31113/works/position/2')).toEqual({
      view: 'mono',
      kind: 'person',
      id: '31113',
      fullUrl: '/person/31113/works/position/2',
    })
    expect(matchTsugumiRoute('/character/86246/photo/13554')).toBeNull()
    expect(matchTsugumiRoute('/person/31113/edit')).toBeNull()

    // P3：单集讨论、小组帖、条目讨论帖、日志长评匹配，排除编辑页与未接管子页
    expect(matchTsugumiRoute('/ep/1227087')).toEqual({
      view: 'topic',
      kind: 'ep',
      id: '1227087',
      fullUrl: '/ep/1227087',
    })
    expect(matchTsugumiRoute('/subject/ep/1227087')).toEqual({
      view: 'topic',
      kind: 'ep',
      id: '1227087',
      fullUrl: '/ep/1227087',
    })
    expect(matchTsugumiRoute('/group/topic/454188')).toEqual({
      view: 'topic',
      kind: 'group-topic',
      id: '454188',
      fullUrl: '/group/topic/454188',
    })
    expect(matchTsugumiRoute('/subject/topic/29079')).toEqual({
      view: 'topic',
      kind: 'subject-topic',
      id: '29079',
      fullUrl: '/subject/topic/29079',
    })
    expect(matchTsugumiRoute('/blog/383515')).toEqual({
      view: 'topic',
      kind: 'blog',
      id: '383515',
      fullUrl: '/blog/383515',
    })
    expect(matchTsugumiRoute('/ep/1227087/edit')).toBeNull()
    expect(matchTsugumiRoute('/subject/400602/ep')).toBeNull()
    expect(matchTsugumiRoute('/group/boring')).toBeNull()

    // 个人主页全一级板块路由匹配，同时排除天窗跨域重定向与单条状态回复楼
    expect(matchTsugumiRoute('/user/sai')).toEqual({ view: 'user', uid: 'sai', fullUrl: '/user/sai' })
    expect(matchTsugumiRoute('/anime/list/sai/collect', '?orderby=rate')).toEqual({
      view: 'user',
      uid: 'sai',
      fullUrl: '/anime/list/sai/collect?orderby=rate',
    })
    expect(matchTsugumiRoute('/user/sai/timeline', '?type=progress')).toEqual({
      view: 'user',
      uid: 'sai',
      fullUrl: '/user/sai/timeline?type=progress',
    })
    expect(matchTsugumiRoute('/user/sai/mono/character')).toEqual({
      view: 'user',
      uid: 'sai',
      fullUrl: '/user/sai/mono/character',
    })
    expect(matchTsugumiRoute('/user/sai/blog/tag/%E6%BC%94%E5%87%BA')).toEqual({
      view: 'user',
      uid: 'sai',
      fullUrl: '/user/sai/blog/tag/%E6%BC%94%E5%87%BA',
    })
    expect(matchTsugumiRoute('/user/sai/index/collect')).toEqual({
      view: 'user',
      uid: 'sai',
      fullUrl: '/user/sai/index/collect',
    })
    expect(matchTsugumiRoute('/user/sai/groups')).toEqual({ view: 'user', uid: 'sai', fullUrl: '/user/sai/groups' })
    expect(matchTsugumiRoute('/user/sai/rev_friends')).toEqual({ view: 'user', uid: 'sai', fullUrl: '/user/sai/rev_friends' })
    expect(matchTsugumiRoute('/user/sai/wiki/character', '?page=2')).toEqual({
      view: 'user',
      uid: 'sai',
      fullUrl: '/user/sai/wiki/character?page=2',
    })
    expect(matchTsugumiRoute('/user/sai/doujin')).toBeNull()
    expect(matchTsugumiRoute('/user/sai/timeline/status/64673004')).toBeNull()
  })

  it('upgrades blurry Bangumi thumbnail URLs to high-res HTTPS', () => {
    expect(upgradeCoverUrl('//lain.bgm.tv/r/100x100/pic/cover/s/92/97/975_YKuWd.jpg'))
      .toBe('https://lain.bgm.tv/r/400/pic/cover/l/92/97/975_YKuWd.jpg')
  })
})

describe('Tsugumi Home DOM Parser (Real Bangumi HTML)', () => {
  it('extracts watching progress, check-in nextEp, timeline, and dual topic streams', () => {
    const samplePath = resolve(import.meta.dirname, '../../ref_prjs/tsugumi_BGMPanel/tmp/index_example.html')
    const html = readFileSync(samplePath, 'utf8')
    const doc = new DOMParser().parseFromString(html, 'text/html')

    const parsed = parseHomePage(doc)
    expect(parsed.user.isLoggedIn).toBe(true)
    expect(parsed.watching.length).toBeGreaterThan(5)

    const op = parsed.watching.find(w => w.id === '975')
    expect(op).toBeDefined()
    expect(op?.title).toBe('航海王')
    expect(op?.watchedCount).toBe(118)
    expect(op?.totalCount).toBe(1155)
    expect(op?.nextEp?.id).toBe('1924')
    expect(op?.isOnAir).toBe(true)

    expect(parsed.timeline.length).toBeGreaterThan(3)
    expect(parsed.timeline[0].user.name).toBe('XBan')
    expect(parsed.groupTopics.length).toBeGreaterThan(3)
    expect(parsed.subjectTopics.length).toBeGreaterThan(3)
  })
})

describe('Tsugumi Subject DOM Parser & Infobox Structuring', () => {
  it('extracts metadata, coreCreators, staff department X-ray cloud, episodes, and comments', () => {
    const html = `
      <!doctype html>
      <html>
        <body>
          <div class="idBadgerNeue">
            <a class="avatar" href="/user/alice" title="Alice">
              <span class="avatarNeue" style="background-image:url('//lain.bgm.tv/pic/user/s/000/01.jpg')"></span>
            </a>
          </div>
          <a href="/logout/abcd1234ef">登出</a>
          <div id="headerSubject">
            <h1 class="nameSingle">
              <a href="/subject/400602" title="葬送的芙莉莲">葬送のフリーレン</a>
              <small class="grey">TV</small>
            </h1>
            <div class="subjectNav">
              <ul class="navTabs">
                <li><a href="/subject/400602" class="focus">概览</a></li>
                <li><a href="/subject/400602/ep">章节</a></li>
              </ul>
            </div>
          </div>
          <div id="bangumiInfo">
            <div class="infobox">
              <a href="//lain.bgm.tv/pic/cover/l/12/34/400602.jpg"><img src="//lain.bgm.tv/pic/cover/c/12/34/400602.jpg" class="cover" /></a>
              <ul id="infobox">
                <li><span class="tip">中文名: </span>葬送的芙莉莲</li>
                <li><span class="tip">话数: </span>28</li>
                <li><span class="tip">放送开始: </span>2023年9月29日</li>
                <li><span class="tip">导演: </span><a href="/person/31113">斎藤圭一郎</a></li>
                <li><span class="tip">动画制作: </span><a href="/person/603">MADHOUSE</a></li>
                <li><span class="tip">分镜: </span><a href="/person/31113">斎藤圭一郎</a>(1, 9)、<a href="/person/42100">藤本航己</a>(9, 19)</li>
                <li><span class="tip">原画: </span>吉原達矢、伍柏諭、小林恵祐</li>
              </ul>
            </div>
          </div>
          <div id="subject_summary">第一行简介<br />第二行简介</div>
          <form id="collectBoxForm">
            <input type="radio" name="interest" value="3" checked />
            <input type="radio" name="rating" value="9" checked />
            <input id="tags" name="tags" value="奇幻 公路片" />
            <textarea id="comment" name="comment">神作预定</textarea>
          </form>
          <ul class="prg_list">
            <li><a href="/ep/1001" id="prg_1001" class="epBtnWatched" title="ep.1 冒険の終わり">01</a></li>
            <li><a href="/ep/1002" id="prg_1002" class="epBtnAir" title="ep.2 魔法">02</a></li>
            <li class="subtitle"><span>OP</span></li>
            <li><a href="/ep/2001" id="prg_2001" class="epBtnAir" title="ep.1 勇者">01</a></li>
          </ul>
          <div id="prginfo_1001" class="prg_popup">
            <span class="tip">中文标题: 冒险结束<br />首播: 2023-09-29<br /><span class="cmt"><a href="/subject/ep/1001">讨论</a> <small>(+297)</small></span></span>
          </div>
          <div id="panelInterestWrapper">
            <div class="global_score">
              <span class="number">8.5</span>
              <span class="description">神作</span>
              <small class="alarm">#43</small>
            </div>
            <div id="ChartWarpper">
              <span property="v:votes">36998</span>
              <ul class="horizontalChart">
                <li><span class="label">10</span><span class="count">(7551)</span></li>
                <li><span class="label">9</span><span class="count">(13075)</span></li>
              </ul>
            </div>
            <div class="frdScore">好友评价：<span class="num">8.7</span> <span class="desc">神作</span> <a href="/subject/400602/collections?filter=friends" class="l">24 人评分</a></div>
          </div>
          <div id="subjectPanelCollect">
            <span class="tip_i"> / <a href="/subject/400602/wishes" class="l">7299人想看</a> / <a href="/subject/400602/collections" class="l">56312人看过</a> / <a href="/subject/400602/doings" class="l">11958人在看</a> / <a href="/subject/400602/on_hold" class="l">2104人搁置</a> / <a href="/subject/400602/dropped" class="l">789人抛弃</a></span>
            <ul class="groupsLine">
              <li>
                <a href="/user/1304138" class="avatar"><span class="avatarNeue" style="background-image:url('//lain.bgm.tv/pic/user/l/icon.jpg')"></span></a>
                <div class="innerWithAvatar"><a href="/user/1304138" class="avatar">五更弦宇</a><span class="starstop-s"><span class="starlight stars8"></span></span><br /><small class="grey">1小时前看过</small></div>
              </li>
            </ul>
          </div>
          <div id="subjectPanelIndex">
            <ul class="groupsLine">
              <li>
                <a href="/user/572404" class="avatar"><span class="avatarNeue" style="background-image:url('//lain.bgm.tv/pic/user/l/000/57/24/572404.jpg')"></span></a>
                <div class="innerWithAvatar"><a href="/index/55040" class="avatar l">【TOP100】Bangumi动画评分人数排行榜</a><br /><small class="grey">by <a href="/user/572404" class="avatar">你是自由的</a></small></div>
              </li>
            </ul>
          </div>
          <ul id="browserItemList">
            <li class="item">
              <a href="/character/86246" title="芙莉莲"><span class="avatarNeue" style="background-image:url('//lain.bgm.tv/pic/crt/m/86246.jpg')"></span></a>
              <p class="title"><a href="/character/86246">フリーレン</a></p>
              <span class="badge_job_tip">主角</span>
              <p class="badge_actor" attr-rlt-primary="1"><a href="/person/7575">種﨑敦美</a></p>
            </li>
          </ul>
          <div id="comment_box">
            <div class="item" data-item-user="u1">
              <a href="/user/u1" class="avatar"><span class="avatarNeue" style="background-image:url('//lain.bgm.tv/pic/user/l/icon.jpg')"></span></a>
              <div class="text">
                <a href="/user/u1" class="l">Bob</a>
                <span class="starlight stars9"></span>
                <small class="grey">看过</small>
                <small class="grey">@ 1h ago</small>
                <p class="comment">非常棒的演出</p>
              </div>
            </div>
          </div>
        </body>
      </html>
    `
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const sub = parseSubjectPage(doc, '400602')

    expect(sub.user.gh).toBe('abcd1234ef')
    expect(sub.titleCn).toBe('葬送的芙莉莲')
    expect(sub.structuredInfobox.metaLine).toContain('TV')
    expect(sub.structuredInfobox.metaLine).toContain('28 话')
    expect(sub.structuredInfobox.metaLine).toContain('MADHOUSE')

    // 导演与动画制作进入核心主创，分镜与原画进入制作班底透视云并保留括号集数附注
    expect(sub.structuredInfobox.coreCreators.map(c => c.role)).toEqual(['导演', '动画制作'])
    const sbDept = sub.structuredInfobox.departments.find(d => d.role === '分镜')
    expect(sbDept?.people.length).toBe(2)
    expect(sbDept?.people[0]).toEqual({ name: '斎藤圭一郎', href: '/person/31113', note: '1, 9' })
    expect(sbDept?.people[1]).toEqual({ name: '藤本航己', href: '/person/42100', note: '9, 19' })

    expect(sub.friendRating).toEqual({
      score: 8.7,
      label: '神作',
      countText: '24 人评分',
      href: '/subject/400602/collections?filter=friends',
    })
    expect(sub.collectionStats).toEqual({
      wish: 7299,
      collect: 56312,
      doing: 11958,
      onHold: 2104,
      dropped: 789,
    })
    expect(sub.whoWatches[0]).toMatchObject({
      name: '五更弦宇',
      status: '1小时前看过',
      stars: 8,
    })
    expect(sub.recommendedIndices[0]).toMatchObject({
      id: '55040',
      title: '【TOP100】Bangumi动画评分人数排行榜',
      authorName: '你是自由的',
    })
  })

  it('parses full long-series /subject/:id/ep page', () => {
    const epHtml = `
      <ul class="line_list">
        <li class="cat">本篇</li>
        <li class="line_odd">
          <h6><a href="/ep/101">1.冒険の始まり</a> <span class="tip">/ 冒险开始</span></h6>
          <small class="grey">首播:2023-09-29 / 讨论:+88</small>
          <span class="statusWatched">看过</span>
        </li>
        <li class="line_even">
          <h6><a href="/ep/102">2.旅立ち</a> <span class="tip">/ 启程</span></h6>
          <span class="epAirStatus"><span class="NA">未放送</span></span>
        </li>
      </ul>
    `
    const doc = new DOMParser().parseFromString(epHtml, 'text/html')
    const eps = parseFullEpisodeListPage(doc)
    expect(eps.length).toBe(2)
    expect(eps[0].code).toBe('01')
    expect(eps[0].titleCn).toBe('冒险开始')
    expect(eps[0].status).toBe('watched')
    expect(eps[1].status).toBe('na')
  })
})

describe('Tsugumi Personal Timeline Parser (/user/:uid/timeline)', () => {
  it('parses .info_full episode check-ins, rated collections, index creations, and say posts', () => {
    const timelineHtml = `
      <div id="columnTimelineInnerB">
        <div id="tmlContent">
          <div id="timeline">
            <h4 class="Header">今天</h4>
            <ul>
              <li id="tml_74836656" class="clearit tml_item" data-item-user="">
                <span class="info_full clearit">看过 <a href="https://bgm.tv/subject/ep/385170" class="l">ep.9 エースへのトス</a>
                  <div class="card card_tiny">
                    <div class="container">
                      <a href="https://bgm.tv/subject/84171"><span class="cover"><img src="//lain.bgm.tv/r/200/pic/cover/l/91/d8/84171_5KpYZ.jpg" /></span></a>
                      <div class="inner">
                        <p class="title"><a href="https://bgm.tv/subject/84171">排球少年 <small class="subtitle grey">ハイキュー!!</small></a></p>
                        <p class="rateInfo"><span class="starstop-one"><span class="starlight stars8"></span></span> <small class="fade">8.1</small></p>
                      </div>
                    </div>
                  </div>
                  <div class="post_actions date"><span title="2026-11-26 12:08" class="titleTip">5小时前</span> · web</div>
                </span>
              </li>
              <li id="tml_74830001" class="clearit tml_item">
                <span class="info_full clearit">看过 <a href="https://bgm.tv/subject/400602" data-subject-name-cn="葬送的芙莉莲" class="l">葬送のフリーレン</a>
                  <div class="collectInfo"><span class="starstop-s"><span class="starlight stars9"></span></span> <span class="comment">神回连发</span></div>
                  <div class="post_actions date"><span title="2026-11-26 10:00" class="titleTip">7小时前</span> · web</div>
                </span>
              </li>
            </ul>
            <h4 class="Header">2026-11-12</h4>
            <ul>
              <li id="tml_74408158" class="clearit tml_item">
                <span class="info_full clearit">创建了新目录：<a href="https://bgm.tv/index/105856" class="l">作画精选</a>
                  <div class="info_sub"><span class="tip_j">由评论快捷创建</span></div>
                  <div class="post_actions date"><span title="2026-11-12 15:00" class="titleTip">14天前</span> · web</div>
                </span>
              </li>
              <li id="tml_64673004" class="clearit tml_item">
                <span class="info_full clearit"><p class="status">今天补完了两部老番</p>
                  <div class="post_actions date"><a href="https://bgm.tv/user/vim/timeline/status/64673004" class="tml_comment l">回复</a> · <span title="2026-02-23" class="titleTip">9月前</span> · web</div>
                </span>
              </li>
            </ul>
          </div>
        </div>
      </div>
    `
    const doc = new DOMParser().parseFromString(timelineHtml, 'text/html')
    const res = parseUserTimelinePage(doc, { id: 'vim', name: 'Vim' })

    expect(res.userId).toBe('vim')
    expect(res.items.length).toBe(4)

    // 第 1 条：单集看过，注意不应误把 .card 内的全站 8 星当成个人评分
    expect(res.items[0].dateHeader).toBe('今天')
    expect(res.items[0].action).toBe('看过')
    expect(res.items[0].targetUrl).toBe('/ep/385170')
    expect(res.items[0].stars).toBeUndefined()
    expect(res.items[0].subject?.id).toBe('84171')
    expect(res.items[0].subject?.title).toBe('排球少年')

    // 第 2 条：个人收藏打 9 星 + 评价
    expect(res.items[1].targetText).toBe('葬送的芙莉莲')
    expect(res.items[1].stars).toBe(9)
    expect(res.items[1].comment).toBe('神回连发')

    // 第 3 条：创建目录
    expect(res.items[2].dateHeader).toBe('2026-11-12')
    expect(res.items[2].action).toBe('创建了新目录')
    expect(res.items[2].targetUrl).toBe('/index/105856')
    expect(res.items[2].comment).toBe('由评论快捷创建')

    // 第 4 条：纯状态吐槽
    expect(res.items[3].action).toBe('说')
    expect(res.items[3].comment).toBe('今天补完了两部老番')
  })
})

describe('Tsugumi P1 Ranking/Browser/Tag & Full Search Parser', () => {
  it('parses /book/browser?sort=rank with attr-params year links, rank badges, collection status, and relative pagination', () => {
    const html = `
      <div id="header"><h1>书籍排行榜</h1></div>
      <div id="columnSubjectBrowserA">
        <div id="browserTools">
          <a href="/book/browser?sort=rank" class="chiiBtn focus">排名</a>
          <a href="/book/browser?sort=date" class="chiiBtn">日期</a>
        </div>
        <ul id="browserItemList">
          <li id="item_490112" class="item odd clearit">
            <a href="/subject/490112" class="subjectCover cover ll">
              <img src="//lain.bgm.tv/pic/cover/s/11/22/490112_abc.jpg" class="cover" />
            </a>
            <div class="inner">
              <h3>
                <a href="/subject/490112" class="l">鬼人幻灯抄</a>
                <small class="grey">鬼人幻燈抄</small>
              </h3>
              <span class="rank"><small>Rank </small>12</span>
              <p class="info tip">14卷全 / 中西モトオ / 双葉社</p>
              <p class="rateInfo">
                <span class="fade">8.6</span> <span class="tip_j">(1420人评分)</span>
              </p>
              <div class="collectBlock"><span class="collectModify">在读</span></div>
            </div>
          </li>
        </ul>
        <div class="page_inner">
          <strong class="p_cur">1</strong>
          <a href="?sort=rank&page=2" class="p">2</a>
          <a href="?sort=rank&page=2" class="p">&rsaquo;&rsaquo;</a>
          <span class="p_edge">(&nbsp;1&nbsp;/&nbsp;50&nbsp;)</span>
        </div>
      </div>
      <div id="columnSubjectBrowserB">
        <div class="sideInner">
          <h2 class="subtitle">分类</h2>
          <ul class="grouped clearit">
            <li><a href="/book/browser?sort=rank" class="focus">全部</a></li>
            <li><a href="/book/browser/novel?sort=rank">小说</a></li>
          </ul>
          <h2 class="subtitle">时间</h2>
          <ul id="airTimeMenu" class="grouped clearit">
            <li><a href="/book/browser/airtime/2026" attr-params="?sort=rank">2026年</a></li>
          </ul>
        </div>
      </div>
    `
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const page = parseBrowserPage(doc, '/book/browser?sort=rank')

    expect(page.kind).toBe('browser')
    expect(page.channel).toBe('book')
    expect(page.items.length).toBe(1)
    expect(page.items[0].id).toBe('490112')
    expect(page.items[0].rank).toBe(12)
    expect(page.items[0].score).toBe(8.6)
    expect(page.items[0].votes).toBe(1420)
    expect(page.items[0].collected).toBe(true)
    expect(page.items[0].cover).toBe('https://lain.bgm.tv/pic/cover/l/11/22/490112_abc.jpg')

    const timeGroup = page.facets.find(f => f.title === '时间')
    expect(timeGroup?.options[0].href).toBe('/book/browser/airtime/2026?sort=rank')
    expect(page.pagination.nextHref).toBe('/book/browser?sort=rank&page=2')
  })

  it('parses /subject_search, /mono_search, and /anime/tag cloud', () => {
    const subSearchHtml = `
      <span class="tip">结果共 28 条</span>
      <ul id="browserItemList">
        <li id="item_400602" class="item odd clearit">
          <div class="inner">
            <h3>
              <span class="ico_subject_type subject_type_2 ll"></span>
              <a href="/subject/400602" class="l">葬送的芙莉莲</a>
            </h3>
            <p class="info tip">28话 / MADHOUSE</p>
            <p class="rateInfo"><span class="fade">8.5</span> <span class="tip_j">(36998人评分)</span></p>
          </div>
        </li>
      </ul>
    `
    const subPage = parseBrowserPage(new DOMParser().parseFromString(subSearchHtml, 'text/html'), '/subject_search/%E8%8A%99%E8%8E%89%E8%8E%B2?cat=all')
    expect(subPage.kind).toBe('search-subject')
    expect(subPage.searchKeyword).toBe('芙莉莲')
    expect(subPage.items[0].category).toBe('anime')

    const monoHtml = `
      <div id="columnSearchB">
        <div class="light_odd clearit">
          <a href="/character/86246" class="avatar"><img src="//lain.bgm.tv/pic/crt/g/12/34/86246.jpg" /></a>
          <div class="inner">
            <h2><a href="/character/86246" class="l">フリーレン / <span class="tip">芙莉莲</span></a></h2>
            <div class="prsn_info"><span class="tip">性别: 女 / 精灵</span></div>
            <small class="na">(+175)</small>
          </div>
        </div>
      </div>
    `
    const monoPage = parseBrowserPage(new DOMParser().parseFromString(monoHtml, 'text/html'), '/mono_search/%E8%8A%99%E8%8E%89%E8%8E%B2?cat=crt')
    expect(monoPage.kind).toBe('search-mono')
    expect(monoPage.monoItems.length).toBe(1)
    expect(monoPage.monoItems[0]).toMatchObject({
      id: '86246',
      kind: 'character',
      name: 'フリーレン',
      nameCn: '芙莉莲',
      comments: '+175',
    })

    const tagIndexHtml = `
      <div id="tagList">
        <a href="/anime/tag/治愈" class="level8">治愈</a><small class="grey">(8202)</small>
        <a href="/anime/tag/公路片" class="level6">公路片</a><small class="grey">(6586)</small>
      </div>
    `
    const tagPage = parseBrowserPage(new DOMParser().parseFromString(tagIndexHtml, 'text/html'), '/anime/tag')
    expect(tagPage.kind).toBe('tag-index')
    expect(tagPage.tagCloud.length).toBe(2)
    expect(tagPage.tagCloud[0]).toEqual({ name: '治愈', count: 8202, href: '/anime/tag/%E6%B2%BB%E6%84%88' })
  })
})

describe('Tsugumi Preset Widget Plugin Registry', () => {
  it('initializes 1/3 independent topic & timeline widgets by default and normalizes invalid sizes', () => {
    const defaults = createDefaultInstalledWidgets()
    expect(defaults.slice(0, 3)).toEqual([
      { id: 'groupTopics', size: 'third' },
      { id: 'subjectTopics', size: 'third' },
      { id: 'myTimeline', size: 'third' },
    ])

    // 允许完全清空或仅保留部分组件，且自动纠偏不在 supportedSizes 内的尺寸档位
    const custom = normalizeInstalledWidgets([
      { id: 'groupTopics', size: 'full' }, // groupTopics 仅支持 third | half，应自动回退为 third
      { id: 'rankQuick', size: 'half' },
      { id: 'unknownWidget', size: 'third' },
      { id: 'rankQuick', size: 'third' }, // 重复项自动去重
    ])
    expect(custom).toEqual([
      { id: 'groupTopics', size: 'third' },
      { id: 'rankQuick', size: 'half' },
    ])
    expect(getWidgetManifest('subjectTopics')?.supportedSizes).toEqual(['third', 'half'])
  })
})

describe('Tsugumi Personal Space & First-Level Subpages Parser (userParser)', () => {
  it('parses /user/:uid overview banner, bio, network badges, sync rate, stats histogram, and showcases', () => {
    const html = `
      <div class="idBadgerNeue"><a class="avatar" href="/user/alice" title="Alice"></a></div>
      <div id="headerProfile">
        <div class="headerAvatar">
          <span class="avatarNeue" style="background-image:url('//lain.bgm.tv/pic/user/s/000/01.jpg')"></span>
        </div>
        <div class="inner">
          <div class="name"><a href="/user/sai">Sai🖖</a> <small class="grey">@sai</small></div>
          <div class="actions">
            <a href="/connect/1?gh=tok" id="connectFrd" class="chiiBtn"><span>加为好友</span></a>
            <a href="/pm/compose/1.chii" class="chiiBtn"><span>发送短消息</span></a>
          </div>
        </div>
        <ul class="navTabs">
          <li><a href="/user/sai" class="focus">时光机</a></li>
          <li><a href="/user/sai/doujin">天窗</a></li>
        </ul>
      </div>
      <div class="userSynchronize">
        <h3>我与Sai的同步率</h3> <small class="hot">/ 38个共同喜好</small>
        <p class="bar"><span class="percent_text rr">74.25%</span></p>
      </div>
      <div id="user_home">
        <div class="user_box">
          <div class="bio">第一行签名<br />第二行签名</div>
          <ul class="network_service">
            <li><span class="service" style="background-color:#F09199">Bangumi</span><span class="tip">2008-6-19 加入</span></li>
            <li><span class="service" style="background-color:#E30B20">NS</span><span class="tip">SW-8449-7304-3894</span></li>
          </ul>
        </div>
        <div id="anime" class="section">
          <div class="horizontalOptions">
            <ul>
              <li><a href="/anime/list/sai/do"><span class="type">在看</span> <span class="num">30</span></a></li>
              <li><a href="/anime/list/sai/collect"><span class="type">看过</span> <span class="num">251</span></a></li>
            </ul>
          </div>
          <div class="listContainer">
            <span class="tip_j">在看</span>
            <ul class="coverList">
              <li class="item">
                <a href="/subject/467461" title="ダンダダン/ 胆大党"><img src="//lain.bgm.tv/pic/cover/s/44/7d/467461.jpg" /></a>
                <span class="name">ダンダダン</span>
              </li>
            </ul>
          </div>
        </div>
      </div>
      <div id="pinnedLayout">
        <ul class="timeline">
          <li>看过 <a href="https://bgm.tv/subject/557818" data-subject-name-cn="小羊肖恩3" class="l">Shaun</a> <small class="time">2026-10-31</small></li>
        </ul>
      </div>
      <div id="userStatsContainers">
        <div id="userStats_all">
          <div class="gridStats">
            <div class="item"><span class="num">1595</span><span class="desc">收藏</span></div>
            <div class="item"><span class="num">1021</span><span class="desc">完成</span></div>
            <div class="item"><span class="num">64.0%</span><span class="desc">完成率</span></div>
            <div class="item"><span class="num">7.70</span><span class="desc">平均分</span></div>
          </div>
          <ul class="horizontalChart">
            <li><span class="label">10</span><span class="count">(13)</span></li>
            <li><span class="label">8</span><span class="count">(315)</span></li>
          </ul>
        </div>
      </div>
    `
    const page = parseUserPage(new DOMParser().parseFromString(html, 'text/html'), '/user/sai')
    expect(page.tab).toBe('overview')
    expect(page.owner.id).toBe('sai')
    expect(page.owner.name).toBe('Sai🖖')
    expect(page.owner.avatar).toBe('https://lain.bgm.tv/pic/user/l/000/01.jpg')
    expect(page.owner.joinDate).toBe('2008-6-19')
    expect(page.owner.bio).toBe('第一行签名\n第二行签名')
    expect(page.owner.networkServices).toEqual([
      { service: 'NS', color: '#E30B20', value: 'SW-8449-7304-3894', href: '' },
    ])
    expect(page.owner.syncPercent).toBe(74.25)
    expect(page.owner.syncCommonCount).toBe(38)
    expect(page.statsByChannel.all?.total).toBe(1595)
    expect(page.statsByChannel.all?.meanScore).toBe('7.70')
    expect(page.overview.categories[0].groups[0].items[0].title).toBe('胆大党')
    expect(page.overview.capsule[0].targetText).toBe('小羊肖恩3')
  })

  it('preserves BBCode-compiled rich HTML in user bio while sanitizing unsafe styles/scripts', () => {
    const html = `
      <div id="headerProfile">
        <div class="name"><a href="/user/massacre_martyr">Tester</a> <small class="grey">@massacre_martyr</small></div>
      </div>
      <div id="user_home">
        <div class="bio">
          <p style="text-align: center; position: fixed;"><span style="font-size:26px; line-height:26px;"><span style="font-weight:bold;"><span style="color: #F56A18;">欢迎来到我的个人介绍页面！</span></span></span></p>
          <span style="text-decoration: line-through;">删除线</span>
          <a href="https://netaba.re/user/massacre_martyr" class="l">评分分布</a>
          <div class="quote"><q>补充：<span class="text_mask" style="background-color:#555;color:#555;"><span class="inner">黑幕内容</span></span></q></div>
          <script>alert(1)</script>
        </div>
      </div>
    `
    const page = parseUserPage(new DOMParser().parseFromString(html, 'text/html'), '/user/massacre_martyr')
    expect(page.owner.bioHtml).toContain('text-align: center')
    expect(page.owner.bioHtml).not.toContain('position: fixed')
    expect(page.owner.bioHtml).toContain('font-size: 26px')
    expect(page.owner.bioHtml).not.toContain('line-height')
    expect(page.owner.bioHtml).toContain('color: #F56A18')
    expect(page.owner.bioHtml).toContain('text-decoration: line-through')
    expect(page.owner.bioHtml).toContain('href="https://netaba.re/user/massacre_martyr"')
    expect(page.owner.bioHtml).toContain('class="tsu-text-mask"')
    expect(page.owner.bioHtml).not.toContain('<script>')
  })

  it('parses collection list items and separates <small> count from #userTagList tag names', () => {
    const html = `
      <div id="headerProfile">
        <div class="name"><a href="/user/vick">Vick</a> <small class="grey">@vick</small></div>
      </div>
      <div id="browserTools">
        <div class="filters">
          <a href="/anime/list/vick/collect?orderby=rate">评价</a>
          <a href="/anime/list/vick/collect?">收藏时间</a>
        </div>
      </div>
      <ul id="browserItemList">
        <li id="item_557818" class="item">
          <a href="/subject/557818" class="subjectCover"><img src="//lain.bgm.tv/pic/cover/s/00/557818.jpg" class="cover" /></a>
          <div class="inner">
            <h3><a href="/subject/557818" class="l">小羊肖恩3</a> <small class="grey">Shaun</small></h3>
            <p class="info tip">1话 / 2026年9月18日</p>
            <p class="collectInfo">
              <span class="starstop-s"><span class="starlight stars8"></span></span>
              <span class="tip_j">2026-10-31</span>
              <span class="tip">标签: 漫改 英国</span>
            </p>
            <div id="comment_box"><div class="text">定格动画质感一流</div></div>
          </div>
        </li>
      </ul>
      <ul id="userTagList">
        <li><a href="/anime/list/vick/collect?tag=%E6%BC%AB%E6%94%B9" class="l"><small>332</small>漫改</a></li>
      </ul>
    `
    const page = parseUserPage(
      new DOMParser().parseFromString(html, 'text/html'),
      '/anime/list/vick/collect?tag=%E6%BC%AB%E6%94%B9',
    )
    expect(page.tab).toBe('collections')
    expect(page.collection.items[0]).toMatchObject({
      id: '557818',
      title: '小羊肖恩3',
      myStars: 8,
      collectedAt: '2026-10-31',
      tags: ['漫改', '英国'],
      comment: '定格动画质感一流',
    })
    expect(page.collection.tags[0]).toEqual({
      name: '漫改',
      count: 332,
      href: '/anime/list/vick/collect?tag=%E6%BC%AB%E6%94%B9',
      active: true,
    })
  })

  it('parses index stats, groups, friends, and wiki records with relative pagination', () => {
    const idxHtml = `
      <div class="index-list">
        <li class="index-item">
          <span class="stats">
            <span class="ico_subject_type subject_type_2"><span class="num">4</span></span>
            <span class="ico_subject_type subject_type_4"><span class="num">3</span></span>
          </span>
          <a href="/index/87787"><h3>我的 2025 年度精选</h3></a>
          <span class="time"><span class="tip_j">2026-1-4</span></span>
        </li>
      </div>
    `
    const idxPage = parseUserPage(new DOMParser().parseFromString(idxHtml, 'text/html'), '/user/sai/index')
    expect(idxPage.index.items[0].stats).toEqual([
      { label: '动画', count: 4 },
      { label: '游戏', count: 3 },
    ])

    const wikiHtml = `
      <div id="columnA">
        <ul class="line_list">
          <li>
            <cite><small class="grey">2026-4-15 15:50</small></cite>
            <h6><a href="/subject/501850">测试条目</a> <span class="tip_j alarm">(不符合收录原则)</span></h6>
          </li>
        </ul>
      </div>
      <div class="page_inner">
        <strong class="p_cur">1</strong>
        <a href="?page=2" class="p">2</a>
      </div>
    `
    const wikiPage = parseUserPage(new DOMParser().parseFromString(wikiHtml, 'text/html'), '/user/sai/wiki/character')
    expect(wikiPage.wiki.items[0]).toMatchObject({
      targetTitle: '测试条目',
      comment: '不符合收录原则',
      isAlarm: true,
    })
    expect(wikiPage.pagination.pages[1].href).toBe('/user/sai/wiki/character?page=2')
  })
})

describe('Tsugumi P2 Mono Parser (/character/:id & /person/:id)', () => {
  it('parses character bio, nested aliases, appearances with CV, relations, and collect action', () => {
    const html = `
      <div id="headerSubject">
        <h1 class="nameSingle"><a href="/character/86246" title="芙莉莲">フリーレン</a> <small class="grey">芙莉莲</small></h1>
        <div class="subjectNav">
          <ul class="navTabs">
            <li><a href="/character/86246" class="focus">概览</a></li>
            <li><a href="/character/86246/album">相册</a></li>
            <li><a href="/character/86246/erase_collect?gh=xyz999">取消收藏</a></li>
          </ul>
        </div>
      </div>
      <div id="columnCrtA">
        <div class="infobox">
          <a href="//lain.bgm.tv/pic/crt/l/b5/86246.jpg" class="cover"><img src="//lain.bgm.tv/pic/crt/m/b5/86246.jpg" class="cover" /></a>
          <ul id="infobox">
            <li><span class="tip">简体中文名: </span>芙莉莲</li>
            <li class="sub_container"><ul><li><span class="tip">别名: </span>Frieren</li></ul></li>
          </ul>
        </div>
      </div>
      <div id="columnCrtB">
        <div class="detail">千年精灵魔法使。</div>
        <ul class="browserList">
          <li>
            <div class="innerLeftItem">
              <a href="/subject/400602" class="subjectCover"><img src="//lain.bgm.tv/pic/cover/s/400602.jpg" class="cover" /></a>
              <div class="inner">
                <h3><span class="ico_subject_type subject_type_2"></span><a class="l" href="/subject/400602">葬送のフリーレン</a></h3>
                <span class="badge_job_tip">主角</span>
                <small class="grey">葬送的芙莉莲</small>
              </div>
            </div>
            <ul class="innerRightList">
              <li>
                <a href="/person/7575" title="種﨑敦美"><img src="//lain.bgm.tv/pic/crt/g/7575.jpg" /></a>
                <div class="inner"><h3><a class="l" href="/person/7575">種﨑敦美</a></h3><span class="tip_j">CV</span></div>
              </li>
            </ul>
          </li>
        </ul>
        <div class="crt_relations">
          <li>
            <p class="sub">老师</p>
            <a href="/character/89180" class="avatar"><span class="coverNeue" style="background-image:url('//lain.bgm.tv/pic/crt/m/89180.jpg')"></span></a>
            <p class="info"><a href="/character/89180" class="title">フランメ</a></p>
          </li>
        </div>
      </div>
    `
    const mono = parseMonoPage(new DOMParser().parseFromString(html, 'text/html'), '/character/86246', html)
    expect(mono.kind).toBe('character')
    expect(mono.name).toBe('フリーレン')
    expect(mono.nameCn).toBe('芙莉莲')
    expect(mono.isCollected).toBe(true)
    expect(mono.infobox).toEqual([
      { label: '简体中文名', value: '芙莉莲' },
      { label: '别名', value: 'Frieren' },
    ])
    expect(mono.works[0]).toMatchObject({
      subjectId: '400602',
      title: '葬送的芙莉莲',
      roles: ['主角'],
    })
    expect(mono.works[0].actors[0]).toMatchObject({
      id: '7575',
      name: '種﨑敦美',
      tag: 'CV',
    })
    expect(mono.relations[0]).toMatchObject({
      id: '89180',
      relation: '老师',
      name: 'フランメ',
    })
  })

  it('parses person voice pairs and collected status on /person/:id/works/voice', () => {
    const html = `
      <div id="headerSubject">
        <h1 class="nameSingle"><a href="/person/7575" title="种崎敦美">種﨑敦美</a> <small class="grey">种崎敦美</small></h1>
      </div>
      <div id="columnCrtB">
        <div class="subjectFilter">
          <ul class="grouped">
            <li class="title"><span>类型</span></li>
            <li><a href="/person/7575/works/voice" class="focus"><span>全部</span></a></li>
            <li><a href="/person/7575/works/voice/anime"><span>动画 (263)</span></a></li>
          </ul>
        </div>
        <ul class="browserList">
          <li>
            <div class="innerLeftItem">
              <a href="/character/86246" title="フリーレン"><img src="//lain.bgm.tv/pic/crt/m/86246.jpg" /></a>
              <div class="inner"><h3><a class="l" href="/character/86246">フリーレン</a><p class="tip">芙莉莲</p></h3></div>
            </div>
            <ul class="innerRightList">
              <li class="voiceWorkItem" data-subject-id="400602" data-collect-type="3">
                <a href="/subject/400602"><img src="//lain.bgm.tv/pic/cover/s/400602.jpg" /></a>
                <div class="inner"><h3><a class="l" href="/subject/400602">葬送のフリーレン</a></h3><small class="grey">葬送的芙莉莲</small><span class="badge_job">主角</span></div>
              </li>
            </ul>
          </li>
        </ul>
      </div>
    `
    const mono = parseMonoPage(new DOMParser().parseFromString(html, 'text/html'), '/person/7575/works/voice', html)
    expect(mono.tab).toBe('voice')
    expect(mono.facets[0].options.length).toBe(2)
    expect(mono.voicePairs[0].character).toMatchObject({ id: '86246', nameCn: '芙莉莲' })
    expect(mono.voicePairs[0].subjects[0]).toMatchObject({
      id: '400602',
      title: '葬送的芙莉莲',
      role: '主角',
      collectedStatus: '在看',
    })
  })
})

describe('Tsugumi P3 Topic & Blog Parser (/ep, /group/topic, /subject/topic, /blog)', () => {
  it('sanitizes XSS while preserving spoilers/smileys and parses group topic with likes & nested sub-replies', () => {
    const html = `
      <div id="pageHeader">
        <h1><span><a href="/group/forum"><img src="//lain.bgm.tv/pic/icon/l/2.jpg" />站务论坛</a> » 讨论</span><br />Bangumi 新版角色发布</h1>
      </div>
      <div id="post_3771627" class="postTopic" data-item-user="sai">
        <div class="re_info"><div class="action"><small>#1 - 2026-3-9 21:44</small></div></div>
        <a href="/user/sai" class="avatar"><span class="avatarNeue" style="background-image:url('//lain.bgm.tv/pic/user/l/sai.jpg')"></span></a>
        <div class="inner">
          <strong><a href="/user/sai" class="l">Sai</a></strong> <span class="sign">(Awesome!)</span>
          <div class="topic_content">正文内容 <script>alert(1)</script><span class="text_mask" style="background:#555">隐藏彩蛋</span></div>
        </div>
      </div>
      <div id="comment_list">
        <div id="post_3771630" class="row_reply" data-item-user="mizudiwood">
          <div class="post_actions re_info">
            <div class="action"><small><a href="#post_3771630" class="floor-anchor">#2</a> - 2026-3-9 21:45</small></div>
            <div class="action"><a href="javascript:void(0);" onclick="subReply('group', 454188, 3771630, 0, 1240217, 21804, 0)">回复</a></div>
          </div>
          <div class="inner">
            <span class="userInfo"><strong><a href="/user/mizudiwood" class="l">mizudiwood</a></strong></span>
            <div class="reply_content">
              <div class="message">前排支持<img src="/img/smiles/tv/15.gif" class="smile" onclick="evil()" /></div>
              <div class="topic_sub_reply">
                <div id="post_3771632" class="sub_reply_bg" data-item-user="sai">
                  <div class="re_info"><div class="action"><small><a class="floor-anchor">#2-1</a> - 2026-3-9 21:48</small></div></div>
                  <div class="inner">
                    <strong><a href="/user/sai">Sai</a></strong>
                    <div class="cmt_sub_content">感谢支持！</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
      <form id="ReplyForm" action="/group/topic/454188/new_reply">
        <input type="hidden" name="formhash" value="470c2c8a" />
        <input type="hidden" name="lastview" value="1795833148" />
      </form>
      <script>
        var data_likes_list = {"3771627":{"80":{"type":8,"main_id":454188,"value":"80","total":129,"emoji":"41","users":[{"username":"beiqi","nickname":"泉"}]}}};
      </script>
    `
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const topic = parseTopicPage(doc, '/group/topic/454188', html)

    expect(topic.kind).toBe('group-topic')
    expect(topic.title).toBe('Bangumi 新版角色发布')
    expect(topic.parentContext?.title).toBe('站务论坛')
    expect(topic.bodyHtml).not.toContain('<script')
    expect(topic.bodyHtml).toContain('class="tsu-text-mask"')
    expect(topic.opLikes[0]).toMatchObject({ emoji: '41', total: 129 })

    expect(topic.floors.length).toBe(1)
    expect(topic.floors[0].floor).toBe('#2')
    expect(topic.floors[0].contentHtml).not.toContain('onclick=')
    expect(topic.floors[0].contentHtml).toContain('class="tsu-bgm-smile"')
    expect(topic.floors[0].replyMeta?.postId).toBe('3771630')
    expect(topic.floors[0].subReplies[0]).toMatchObject({
      floor: '#2-1',
      isOp: true,
      plainText: '感谢支持！',
    })
    expect(topic.replyForm).toEqual({
      canReply: true,
      action: '/group/topic/454188/new_reply',
      formhash: '470c2c8a',
      lastview: '1795833148',
    })
  })

  it('parses /ep/:id with sideEpList and /blog/:id with related subjects', () => {
    const epHtml = `
      <div id="headerSubject"><h1 class="nameSingle"><a href="/subject/400602" title="葬送的芙莉莲">葬送のフリーレン</a></h1></div>
      <div id="columnEpA">
        <h2 class="title">ep.18 一级魔法使选拔测验 <small><a href="/ep/1227018/edit">[修改]</a></small></h2>
        <div class="epDesc"><span class="tip">时长: 24:00 / 首播: 2024-01-12</span><br />本集简介正文</div>
      </div>
      <div id="columnEpB">
        <ul class="sideEpList">
          <li class="odd"><span class="epAirStatus"><span class="Watched"></span></span><a href="/ep/1227017"><small class="grey">ep.17</small> 保重身体</a></li>
          <li class="even cur"><span class="epAirStatus"><span class="Air"></span></span><a href="/ep/1227018"><small class="grey">ep.18</small> 选拔测验</a></li>
        </ul>
      </div>
    `
    const epData = parseTopicPage(new DOMParser().parseFromString(epHtml, 'text/html'), '/ep/1227018', epHtml)
    expect(epData.kind).toBe('ep')
    expect(epData.title).toBe('ep.18 一级魔法使选拔测验')
    expect(epData.readingMeta).toContain('首播: 2024-01-12')
    expect(epData.sideEpisodes.length).toBe(2)
    expect(epData.sideEpisodes[0].status).toBe('watched')
    expect(epData.sideEpisodes[1].active).toBe(true)

    const cleanFragment = sanitizeRichHtml(
      new DOMParser().parseFromString('<div><a href="https://bgm.tv/subject/400602" target="_blank">站内</a></div>', 'text/html').body.firstElementChild,
    )
    expect(cleanFragment).toBe('<a href="/subject/400602">站内</a>')
  })
})

describe('P4 Channel Portal & Rakuen Parsers', () => {
  it('matches P4 channel portals, /rakuen, and normalizes /rakuen/topic/* deep links', () => {
    expect(matchTsugumiRoute('/anime')).toEqual({ view: 'channel', channel: 'anime', fullUrl: '/anime' })
    expect(matchTsugumiRoute('/music/')).toEqual({ view: 'channel', channel: 'music', fullUrl: '/music' })
    expect(matchTsugumiRoute('/rakuen')).toEqual({ view: 'rakuen', fullUrl: '/rakuen' })
    expect(matchTsugumiRoute('/rakuen/topiclist', '?type=group')).toEqual({
      view: 'rakuen',
      fullUrl: '/rakuen/topiclist?type=group',
    })
    expect(matchTsugumiRoute('/rakuen/topic/group/454188')).toEqual({
      view: 'topic',
      kind: 'group-topic',
      id: '454188',
      fullUrl: '/group/topic/454188',
    })
    expect(matchTsugumiRoute('/rakuen/topic/crt/75201')).toEqual({
      view: 'mono',
      kind: 'character',
      id: '75201',
      fullUrl: '/character/75201',
    })
  })

  it('parses Channel portal DOM (#columnSubjectBrowserA & #columnSubjectBrowserB)', () => {
    const html = `
      <div id="columnSubjectBrowserA">
        <div class="section">
          <h2 class="title">注目动画 <small>30 天内高热度焦点</small><a href="/anime/browser?sort=trends" class="more">更多</a></h2>
          <ul class="featuredItems">
            <li class="mainItem">
              <a href="/subject/400602" title="葬送的芙莉莲" class="grid" style="background-image:url('//lain.bgm.tv/pic/cover/m/12/34/400602.jpg')"></a>
              <p><a href="/subject/400602" class="title">葬送的芙莉莲</a><br /><small class="grey">24244 人关注</small></p>
            </li>
          </ul>
        </div>
        <div id="entry_list">
          <div id="item_348102" class="item clearit">
            <p class="cover"><a href="/blog/348102" title="时间流逝与演出克制" class="avatar"><img src="//lain.bgm.tv/pic/cover/c/12/34/400602.jpg" /></a></p>
            <div class="entry">
              <h2 class="title"><a href="/blog/348102">时间流逝与演出克制</a></h2>
              <div class="time"><a href="/user/yunli">云栗</a> 评论 <a href="/subject/400602">葬送的芙莉莲</a> <small class="time">3小时前</small> <span class="orange">(+28)</span></div>
              <div class="content">摘录正文内容<a href="/blog/348102" class="l">(more)</a></div>
            </div>
          </div>
        </div>
        <ul class="coversSmall">
          <li>
            <a href="/subject/414467" title="迷宫饭"><img src="//lain.bgm.tv/pic/cover/g/56/78/414467.jpg" class="grid" /></a>
            <a href="/user/lipu_314" class="l">lipu_314</a> 在看
          </li>
        </ul>
        <table class="topic_list">
          <tr>
            <td class="subject"><a href="/subject/topic/38201" class="l">一级魔法使体系考据</a> <small class="grey">(+34)</small></td>
            <td><a href="/subject/400602" class="grey">葬送的芙莉莲</a></td>
            <td><a href="/user/u5">二次元大王</a></td>
            <td align="right"><small class="grey">2026-11-28</small></td>
          </tr>
        </table>
      </div>
      <div id="columnSubjectBrowserB">
        <div class="sideInner">
          <h2 class="subtitle">分类</h2>
          <ul class="grouped clearit">
            <li><a href="/anime/browser/tv">TV</a></li>
            <li><a href="javascript:void(0)" id="year_more">来年们</a></li>
          </ul>
        </div>
      </div>
    `
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const data = parseChannelPage(doc, '/anime')

    expect(data.channel).toBe('anime')
    expect(data.trending.length).toBe(1)
    expect(data.trending[0]).toMatchObject({
      id: '400602',
      title: '葬送的芙莉莲',
      watcherCount: 24244,
    })
    expect(data.trending[0].cover).toContain('/pic/cover/l/')
    expect(data.blogs[0]).toMatchObject({
      id: '348102',
      title: '时间流逝与演出克制',
      authorName: '云栗',
      subjectId: '400602',
      replies: 28,
      excerpt: '摘录正文内容',
    })
    expect(data.friendWatch[0]).toMatchObject({
      subjectId: '414467',
      friendName: 'lipu_314',
      action: '在看',
    })
    expect(data.topics[0]).toMatchObject({
      id: '38201',
      replies: 34,
      subjectId: '400602',
      authorName: '二次元大王',
    })
    expect(data.facetGroups).toEqual([
      { label: '分类', items: [{ label: 'TV', href: '/anime/browser/tv' }] },
    ])
  })

  it('parses Rakuen topiclist DOM across group, ep, crt, and blog prefixes', () => {
    const html = `
      <div id="eden_tpc_list">
        <ul>
          <li id="item_group_454188" class="item_list" data-item-user="sai">
            <a href="/rakuen/topic/group/454188" title="Sai" class="avatar l"><span class="avatarNeue" style="background-image:url('//lain.bgm.tv/pic/user/s/000/00/00/1.jpg')"></span></a>
            <div class="inner">
              <a href="/rakuen/topic/group/454188" class="title avatar l">新版角色发布</a>
              <small class="grey">(+58)</small>
              <span class="row"><a href="/group/forum">站务论坛</a><small class="time">...4分钟前</small></span>
            </div>
          </li>
          <li id="item_ep_1227018" class="item_list">
            <a href="/rakuen/topic/ep/1227018" class="avatar l"><span class="avatarNeue" style="background-image:url('//lain.bgm.tv/pic/cover/g/12/34/400602.jpg')"></span></a>
            <div class="inner">
              <a href="/rakuen/topic/ep/1227018" class="title avatar l">ep.18 选拔测验</a>
              <small class="grey">(+146)</small>
              <span class="row"><a href="/subject/400602">葬送的芙莉莲</a><small class="time">...11分钟前</small></span>
            </div>
          </li>
          <li id="item_blog_382690" class="item_list" data-item-user="1008814">
            <a href="/blog/382690" class="avatar l"><span class="avatarNeue" data-user="1008814" style="background-image:url('//lain.bgm.tv/pic/user/l/1008814.jpg')"></span></a>
            <div class="inner">
              <a href="/blog/382690" class="title avatar l">山田尚子影像论</a>
              <small class="grey">(+4)</small>
              <span class="row"><small class="time">...20分钟前</small></span>
            </div>
          </li>
          <li id="item_crt_75201" class="item_list">
            <a href="/rakuen/topic/crt/75201" class="avatar l"><span class="avatarNeue" style="background-image:url('//lain.bgm.tv/pic/crt/m/75201.jpg')"></span></a>
            <div class="inner">
              <a href="/rakuen/topic/crt/75201" class="title avatar l">芙莉莲</a>
              <small class="grey">(+83)</small>
              <span class="row"><small class="time">...42分钟前</small></span>
            </div>
          </li>
        </ul>
      </div>
    `
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const rk = parseRakuenPage(doc, '/rakuen/topiclist?type=all')

    expect(rk.items.length).toBe(4)
    expect(rk.items[0]).toMatchObject({
      kind: 'group',
      id: '454188',
      title: '新版角色发布',
      canonicalUrl: '/group/topic/454188',
      replies: 58,
      sourceTitle: '站务论坛',
      sourceUrl: '/group/forum',
    })
    expect(rk.items[1]).toMatchObject({
      kind: 'ep',
      id: '1227018',
      title: 'ep.18 选拔测验',
      canonicalUrl: '/ep/1227018',
      replies: 146,
      sourceTitle: '葬送的芙莉莲',
    })
    expect(rk.items[2]).toMatchObject({
      kind: 'blog',
      id: '382690',
      title: '山田尚子影像论',
      canonicalUrl: '/blog/382690',
      replies: 4,
    })
    expect(rk.items[3]).toMatchObject({
      kind: 'crt',
      id: '75201',
      title: '芙莉莲',
      canonicalUrl: '/character/75201',
      replies: 83,
    })
  })

  it('matches and parses /mono overview and /character directory pages accurately', () => {
    expect(matchTsugumiRoute('/mono')).toEqual({ view: 'monoPortal', mode: 'overview', fullUrl: '/mono' })
    expect(matchTsugumiRoute('/character', '?orderby=collects')).toEqual({
      view: 'monoPortal',
      mode: 'character',
      fullUrl: '/character?orderby=collects',
    })
    expect(matchTsugumiRoute('/person', '?type=1')).toEqual({
      view: 'monoPortal',
      mode: 'person',
      fullUrl: '/person?type=1',
    })

    const overviewHtml = `
      <div id="main">
        <div class="section">
          <a href="/character" class="rr l">更多角色 »</a>
          <h2 class="title">近期注目角色</h2>
          <ul class="coversSmall">
            <li class="clearit">
              <a href="/character/75201" title="フリーレン"><img src="//lain.bgm.tv/pic/crt/m/01/75201.jpg"></a>
              <a href="/character/75201" class="l">フリーレン</a>
              <p class="info"><small class="grey">芙莉莲</small></p>
            </li>
          </ul>
        </div>
        <div class="sideInner">
          <h2 class="subtitle">今日生日角色 <small><a href="/character?month=11&day=28" class="l">(x57)</a></small></h2>
          <div class="side clearit">
            <dl class="side_port">
              <dt><a href="/character/382"><span style="background-image:url('//lain.bgm.tv/pic/crt/g/4f/382.jpg')"></span></a></dt>
              <dd><a href="/character/382" class="avatar l">綾瀬みか</a></dd>
            </dl>
          </div>
        </div>
      </div>
    `
    const overview = parseMonoPortalPage(new DOMParser().parseFromString(overviewHtml, 'text/html'), '/mono')
    expect(overview.mode).toBe('overview')
    expect(overview.mainSections[0]).toMatchObject({
      title: '近期注目角色',
      moreUrl: '/character',
      kind: 'character',
    })
    expect(overview.mainSections[0].items[0]).toMatchObject({
      id: '75201',
      name: 'フリーレン',
      nameCn: '芙莉莲',
      url: '/character/75201',
    })
    expect(overview.sideSections[0]).toMatchObject({
      title: '今日生日角色',
      countText: 'x57',
      moreUrl: '/character?month=11&day=28',
    })

    const dirHtml = `
      <div id="columnCrtBrowserA">
        <h3>类型</h3>
        <ul><li><a href="person?type=1" class="l">声优</a></li></ul>
      </div>
      <div id="columnCrtBrowserB">
        <div class="crtTools">
          <span class="tip"><a href="?orderby=collects" class="l">按收藏排序</a> · <a href="?orderby=comment" class="l">按评论排序</a></span>
        </div>
        <div class="browserCrtList">
          <div id="item_person7575" class="light_odd clearit">
            <a href="/person/7575" class="avatar"><img src="//lain.bgm.tv/pic/crt/m/22/7575.jpg"></a>
            <div class="rr"><a href="/person/7575" class="tip icons_cmt">讨论</a> <small class="na">(+428)</small></div>
            <div>
              <h3><a href="/person/7575" class="l">種﨑敦美</a></h3>
              <div class="prsn_info"><span class="badge_job">声优</span><span class="tip"> / 生日 9月27日</span></div>
            </div>
          </div>
        </div>
      </div>
    `
    const dir = parseMonoPortalPage(new DOMParser().parseFromString(dirHtml, 'text/html'), '/person?type=1&orderby=collects')
    expect(dir.mode).toBe('person')
    expect(dir.facets[0].options[0]).toMatchObject({ label: '声优', href: '/person?type=1', active: true })
    expect(dir.sortOptions[0]).toMatchObject({ label: '按收藏排序', active: true })
    expect(dir.directoryItems[0]).toMatchObject({
      id: '7575',
      name: '種﨑敦美',
      jobs: ['声优'],
      info: '生日 9月27日',
      comments: 428,
      url: '/person/7575',
    })
  })

  it('extracts logged-in UserProfile from real bgm.tv absolute #dock / .idBadgerNeue URLs and normalizes cross-mirror links', () => {
    const fullHeaderHtml = `
      <div class="idBadgerNeue">
        <a class="avatar" href="https://bgm.tv/user/1240217">
          <span class="avatarNeue avatarSize32 ll" style="background-image:url('//lain.bgm.tv/pic/user/s/icon.jpg')"></span>
        </a>
        <ul id="badgeUserPanel">
          <li class="single"><a href="https://bgm.tv/user/1240217" class="icon"><span>我的时光机</span></a></li>
          <li class="single"><a href="https://doujin.bgm.tv/user/1240217">天窗专页</a></li>
          <li class="single"><a href="https://bgm.tv/logout/470c2c8a">登出</a></li>
        </ul>
      </div>
      <div id="dock">
        <ul>
          <li class="first"><a href="https://bgm.tv/user/1240217" title="时光机"><span class="ico_home">Atri</span></a></li>
          <li class="legacy"><a href="https://bgm.tv/logout/470c2c8a" class="logout">登出</a></li>
        </ul>
      </div>
      <div id="timeline">
        <h4 class="Header">今天</h4>
        <ul>
          <li id="tml_74889153" class="clearit tml_item" data-item-user="1240217">
            <span class="info clearit"><a href="https://bgm.tv/user/1240217" class="l">Atri</a> 在看 <a href="https://bgm.tv/subject/37252" class="l">VS騎士ラムネ&amp;40炎</a></span>
          </li>
        </ul>
      </div>
    `
    const home = parseHomePage(new DOMParser().parseFromString(fullHeaderHtml, 'text/html'))
    expect(home.user).toMatchObject({
      id: '1240217',
      name: 'Atri',
      url: '/user/1240217',
      isLoggedIn: true,
      gh: '470c2c8a',
    })
    expect(home.timeline[0].user.url).toBe('/user/1240217')
    expect(home.timeline[0].targetUrl).toBe('/subject/37252')

    // Rakuen shell page only has #dock without .idBadgerNeue
    const rakuenDockOnlyHtml = `
      <div id="rakuenHeader"></div>
      <div id="dock">
        <ul>
          <li class="first"><a href="https://bgm.tv/user/1240217" title="时光机"><span>Atri</span></a></li>
          <li class="legacy"><a href="https://bgm.tv/logout/470c2c8a" class="logout">登出</a></li>
        </ul>
      </div>
    `
    const dockUser = parseUserProfile(new DOMParser().parseFromString(rakuenDockOnlyHtml, 'text/html'))
    expect(dockUser).toMatchObject({
      id: '1240217',
      name: 'Atri',
      url: '/user/1240217',
      isLoggedIn: true,
      gh: '470c2c8a',
    })

    expect(isBangumiHost('bgm.tv')).toBe(true)
    expect(isBangumiHost('bangumi.tv')).toBe(true)
    expect(isBangumiHost('www.chii.in')).toBe(true)
    expect(isBangumiHost('doujin.bgm.tv')).toBe(false)
    expect(toLocalBangumiPath('https://bgm.tv/subject/ep/1738543#post_1')).toBe('/ep/1738543#post_1')
    expect(toLocalBangumiPath('https://doujin.bgm.tv/user/1240217')).toBe('https://doujin.bgm.tv/user/1240217')
  })
})

describe('Timeline Relation / Batch Items & Single-Choice Likes Regression', () => {
  it('parses friend-addition, multi-friend, deactivated-user, status-say, and multi-subject timeline entries cleanly', () => {
    const html = `
      <div id="timeline">
        <h4 class="Header">今天</h4>
        <ul>
          <li id="tml_1" class="clearit tml_item" data-item-user="729218">
            <span class="avatar"><a href="https://bgm.tv/user/729218" class="avatar"><span class="avatarNeue" style="background-image:url('//lain.bgm.tv/pic/user/l/729218.jpg')"></span></a></span>
            <span class="info clearit"><a href="https://bgm.tv/user/865297" class="l rr"><span class="cover"><img src="//lain.bgm.tv/pic/user/l/865297.jpg" alt="ray" width="60"></span></a><a href="https://bgm.tv/user/729218" class="l">Lin</a> 将 <a href="https://bgm.tv/user/865297" class="l">ray</a> 加为了好友 <div class="post_actions date"><span title="2026-04-05" class="titleTip">1天前</span> · web</div></span>
          </li>
          <li id="tml_2" class="clearit tml_item" data-item-user="kotami">
            <span class="avatar"><a href="https://bgm.tv/user/kotami" class="avatar"><span class="avatarNeue" style="background-image:url('//lain.bgm.tv/pic/user/l/816146.jpg')"></span></a></span>
            <span class="info clearit"><a href="https://bgm.tv/user/kotami" class="l">Kotami</a> 将 <a href="https://bgm.tv/user/koukiyo" class="l">Koukiyo</a>、<a href="https://bgm.tv/user/wang8dan" class="l">黄昏喵</a> 2位成员加为了好友<div class="info_sub"><span class="tip_j"></span></div><div class="post_actions date"><span class="titleTip">2小时前</span></div></span>
          </li>
          <li id="tml_3" class="clearit tml_item" data-item-user="852391">
            <span class="info clearit"><a href="https://bgm.tv/user/" class="l rr"><span class="cover"><img src="//lain.bgm.tv/pic/user/l/" alt=""></span></a><a href="https://bgm.tv/user/852391" class="l">Takeyama</a> 将 <a href="https://bgm.tv/user/" class="l"></a> 加为了好友 <div class="post_actions date"><span class="titleTip">10分钟前</span></div></span>
          </li>
          <li id="tml_4" class="clearit tml_item" data-item-user="wind">
            <span class="info clearit"><a href="https://bgm.tv/user/wind" class="l">DUE_SOUTH</a> <p class="status">在看新版黑娘打盹w</p><div class="post_actions date"><span class="titleTip">刚刚</span></div></span>
          </li>
          <li id="tml_5" class="clearit tml_item" data-item-user="729218">
            <span class="info clearit"><a href="https://bgm.tv/user/729218" class="l">Lin</a> 在看 <a href="https://bgm.tv/subject/568572" class="l">黄泉のツガイ</a>、<a href="https://bgm.tv/subject/576121" class="l">あかね噺</a> 2 部番组 <div class="post_actions date"><span class="titleTip">3小时前</span></div></span>
          </li>
        </ul>
      </div>
    `
    const parsed = parseHomePage(new DOMParser().parseFromString(html, 'text/html'))
    expect(parsed.timeline).toHaveLength(5)

    // 1. 单人加好友：不会因右侧浮动头像 a.rr 污染发起人，也不会误吞 /user/ 目标链接或丢失「加为了好友」后缀
    expect(parsed.timeline[0]).toMatchObject({
      user: { id: '729218', name: 'Lin', url: '/user/729218' },
      action: '将',
      targetText: 'ray',
      targetUrl: '/user/865297',
      actionSuffix: '加为了好友',
    })

    // 2. 多人加好友：完整保留 extraTargets 与人数后缀
    expect(parsed.timeline[1]).toMatchObject({
      user: { id: 'kotami', name: 'Kotami' },
      action: '将',
      targetText: 'Koukiyo',
      targetUrl: '/user/koukiyo',
      extraTargets: [{ text: '黄昏喵', url: '/user/wang8dan' }],
      actionSuffix: '2位成员加为了好友',
    })

    // 3. 对方已注销的加好友动态：优雅降级为完整可读文案而非孤立「将」字
    expect(parsed.timeline[2]).toMatchObject({
      user: { id: '852391', name: 'Takeyama' },
      action: '将已注销成员加为了好友',
      targetText: '',
    })

    // 4. 纯状态吐槽：动作归为「说」而非「更新了动态」
    expect(parsed.timeline[3]).toMatchObject({
      action: '说',
      comment: '在看新版黑娘打盹w',
    })

    // 5. 批量追番：保留多条目链接与「2 部番组」后缀
    expect(parsed.timeline[4]).toMatchObject({
      action: '在看',
      targetText: '黄泉のツガイ',
      extraTargets: [{ text: 'あかね噺', url: '/subject/576121' }],
      actionSuffix: '2 部番组',
    })

    // 个人时间线 (/user/:uid/timeline) 的 .info_full 结构同样完整解析加好友动态
    const personalDoc = new DOMParser().parseFromString(`
      <div id="timeline">
        <ul>
          <li id="tml_9" class="clearit tml_item">
            <span class="info_full clearit"><a href="https://bgm.tv/user/852391" class="l rr"><span class="cover"><img src="//lain.bgm.tv/pic/user/l/852391.jpg" width="60"></span></a>将 <a href="https://bgm.tv/user/852391" class="l">Takeyama</a> 加为了好友 <div class="post_actions date"><span class="titleTip">5分钟前</span></div></span>
          </li>
        </ul>
      </div>
    `, 'text/html')
    const personal = parseUserTimelinePage(personalDoc, { id: 'mizudiwood', name: 'mizudiwood' })
    expect(personal.items[0]).toMatchObject({
      action: '将',
      targetText: 'Takeyama',
      targetUrl: '/user/852391',
      actionSuffix: '加为了好友',
    })
  })

  it('enforces single-reaction-per-user mutual exclusion and liveSelected animation flag when toggling likes', async () => {
    setActivePinia(createPinia())
    const store = useTsugumiStore()
    store.isDevMock = true

    const reactions = normalizeLikeReactionsForPost(
      {
        80: { type: 8, main_id: 454188, value: '80', total: 1, emoji: '41', selected: true, users: [{ username: 'me', nickname: '我' }] },
        140: { type: 8, main_id: 454188, value: '140', total: 3, emoji: '101', selected: false, users: [{ username: 'u1', nickname: 'A' }] },
      },
      '3771630',
      'gh123',
      'me',
    )

    // 初始已选 value=80 (total=1)，现改点 value=140：旧反应归零自动移除，新反应 +1 且标记 liveSelected
    await store.toggleFloorLike(reactions, '140', { type: '8', mainId: '454188', relatedId: '3771630' })
    expect(reactions).toHaveLength(1)
    expect(reactions[0]).toMatchObject({
      value: '140',
      total: 4,
      selected: true,
      liveSelected: true,
    })

    // 再从反应盘新增一个此前无人点过的表情 value=54 (bgm38)：140 自动减回 3 且取消选中，54 新增为 1
    await store.toggleFloorLike(reactions, '54', { type: '8', mainId: '454188', relatedId: '3771630' })
    expect(reactions.find(r => r.value === '140')).toMatchObject({
      total: 3,
      selected: false,
      liveSelected: false,
    })
    expect(reactions.find(r => r.value === '54')).toMatchObject({
      emoji: '15',
      total: 1,
      selected: true,
      liveSelected: true,
    })

    // 再次点击当前已选的 value=54：取消自己的贴贴并从列表中移除归零胶囊
    await store.toggleFloorLike(reactions, '54', { type: '8', mainId: '454188', relatedId: '3771630' })
    expect(reactions.find(r => r.value === '54')).toBeUndefined()
    expect(reactions.every(r => !r.selected)).toBe(true)
  })
})

describe('parseUserTimelinePage & parseTimelineStatusReplies (full native parity)', () => {
  it('parses deleteUrl, replyUrl, replyCount, source, thumbs, and likes_grid + data_likes_list', () => {
    const html = `
      <html>
        <head></head>
        <body>
          <div id="headerProfile">
            <div class="nameSingle"><a href="/user/xban">XBan</a></div>
          </div>
          <div id="timeline">
            <h4 class="Header">今天</h4>
            <ul>
              <li id="tml_75557424" class="clearit tml_item">
                <span class="info_full clearit">
                  看过 <a class="l" href="https://bgm.tv/subject/622288">FX戦士くるみちゃん</a>
                  <div class="collectInfo"><div class="comment"><span class="starstop-s"><span class="starlight stars6"></span></span> 挺有意思</div></div>
                  <div class="card"><div class="container">
                    <a href="https://bgm.tv/subject/622288"><span class="cover"><img src="//lain.bgm.tv/r/200/pic/cover/l/d3/99/622288_nmbC3.jpg" /></span></a>
                    <div class="inner"><p class="title"><a href="https://bgm.tv/subject/622288">FX战士久留美</a></p></div>
                  </div></div>
                  <div class="likes_grid" id="likes_grid_53519377"></div>
                  <div class="post_actions date">
                    <a class="tml_comment l" href="https://bgm.tv/user/xban/timeline/status/75557424">2 条回复</a> ·
                    <span class="titleTip" title="2026-12-19 19:13">18小时前</span> · mobile
                    <a class="tml_del" href="/erase/tml/75557424?gh=abc12345" title="删除">del</a>
                  </div>
                </span>
              </li>
              <li id="tml_75542764" class="clearit tml_item">
                <span class="info_full clearit">
                  <a class="l rr" href="https://bgm.tv/user/massacre_martyr"><span class="cover"><img alt="ginko" src="//lain.bgm.tv/pic/user/l/000/81/55/815548.jpg" width="60" /></span></a>
                  将 <a class="l" href="https://bgm.tv/user/massacre_martyr">ginko</a> 加为了好友
                  <div class="post_actions date">
                    <span class="titleTip" title="2026-12-19 08:00">1天前</span> · web
                  </div>
                </span>
              </li>
            </ul>
          </div>
          <script>
            var data_likes_list = {"53519377":[{"type":40,"main_id":"622288","value":"0","total":1,"emoji":"44","users":[{"username":"hibiki916","nickname":"秋蘊藉"}]}]};
          </script>
        </body>
      </html>
    `
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const parsed = parseUserTimelinePage(doc, { id: 'xban', name: 'XBan' }, { gh: 'abc12345', viewerId: 'xban', isSelf: true })
    expect(parsed.items).toHaveLength(2)

    const first = parsed.items[0]
    expect(first.deleteUrl).toBe('/erase/tml/75557424?gh=abc12345')
    expect(first.replyUrl).toBe('/user/xban/timeline/status/75557424')
    expect(first.replyCount).toBe(2)
    expect(first.source).toBe('mobile')
    expect(first.likes).toHaveLength(1)
    expect(first.likes?.[0].total).toBe(1)
    expect(first.likeTarget).toEqual({ type: '40', mainId: '622288', relatedId: '53519377' })

    const second = parsed.items[1]
    // fallback deleteUrl synthesized when isSelf + gh present
    expect(second.deleteUrl).toBe('/erase/tml/75542764?gh=abc12345')
    expect(second.source).toBe('web')
    expect(second.thumbs).toHaveLength(1)
    expect(second.thumbs?.[0].url).toBe('/user/massacre_martyr')
  })

  it('parses timeline status replies and form metadata', () => {
    const html = `
      <html><body>
        <ul class="sub_reply_list">
          <li id="reply_1"><a class="l" href="/user/alice">Alice</a>: 说得对 <small class="grey">10分钟前</small></li>
        </ul>
        <form action="/timeline/75557424/ajax/reply" method="post">
          <input type="hidden" name="formhash" value="fh999" />
          <textarea name="content"></textarea>
        </form>
      </body></html>
    `
    const doc = new DOMParser().parseFromString(html, 'text/html')
    const res = parseTimelineStatusReplies(doc, '/user/xban/timeline/status/75557424')
    expect(res.canReply).toBe(true)
    expect(res.formAction).toBe('/timeline/75557424/ajax/reply')
    expect(res.formhash).toBe('fh999')
    expect(res.replies).toHaveLength(1)
    expect(res.replies[0].userName).toBe('Alice')
    expect(res.replies[0].content).toBe('说得对')
  })
})
