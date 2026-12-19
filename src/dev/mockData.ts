import { structureInfobox } from '~/parsers/subjectParser'
import type {
  BrowserPageData,
  BrowserSubjectItem,
  ChannelPageData,
  ChannelSlug,
  CollectionStatusSlug,
  EpisodeItem,
  HomePageData,
  InfoboxField,
  MonoKind,
  MonoPageData,
  MonoPortalPageData,
  MonoTabId,
  RakuenPageData,
  RakuenTopicItem,
  SubjectCategory,
  SubjectPageData,
  TimelineEntry,
  TopicCommentFloor,
  TopicPageData,
  TopicViewKind,
  UserPageData,
  UserStatsSummary,
  UserTabId,
} from '~/types/bangumi'
import { getActionVerb, normalizeBgmAssetUrl } from '~/utils/url'

function buildMockEps(total: number, watched: number, prefixId: number): EpisodeItem[] {
  const titlesCn = [
    '冒险的终点', '不见得一定是靠魔法…', '杀人魔法', '魂眠之地', '死者的幻影',
    '村子的英雄', '宛如童话般的事物', '葬送的芙莉莲', '断头台阿乌拉', '强大的魔法使',
    '北侧诸国的冬天', '真正的勇者', '同族嫌恶', '属于年轻人的特权', '棘手事的气味',
    '长寿朋友', '保重身体', '一级魔法使选拔测验', '周密的计划', '必要的杀戮',
    '魔法的世界', '次日起就是敌人', '攻略零落王墓', '完美的复制体', '致命破绽',
    '魔法的高峰', '人类的时代', '下次再见的时候会很难为情吧',
  ]
  const titlesJp = [
    '冒険の終わり', '別に魔法じゃなくたって…', '人を殺す魔法', '魂の眠る地', '死者の幻影',
    '村の英雄', 'おとぎ話のようなもの', '葬送のフリーレン', '断頭台のアウラ', '強い魔法使い',
    '北側諸国の冬', '本物の勇者', '同族嫌悪', '若者の特権', '厄介事の匂い',
    '長寿友達', 'じゃあ元気で', '一級魔法使い選抜試験', '入念な計画', '必要な殺し',
    '魔法の世界', '次からは敵同士', '零落の王墓', '完璧な複製体', '致命的な隙',
    '魔法の高み', '人間の時代', 'また会ったときに恥ずかしいからね',
  ]
  return Array.from({ length: total }, (_, idx) => {
    const n = idx + 1
    const code = String(n).padStart(2, '0')
    return {
      id: String(prefixId + n),
      sort: n,
      code,
      cat: '本篇',
      titleCn: titlesCn[idx % titlesCn.length],
      titleJp: titlesJp[idx % titlesJp.length],
      airDate: `2025-10-${String((idx % 28) + 1).padStart(2, '0')}`,
      duration: '00:24:00',
      comments: 42 + ((idx * 37) % 190),
      status: n <= watched ? 'watched' : n === total && total > 20 ? 'na' : 'air',
      url: `/ep/${prefixId + n}`,
    }
  })
}

export function createDevMockHome(): HomePageData {
  const frierenEps = buildMockEps(28, 18, 1227000)
  const meshiEps = buildMockEps(24, 15, 1300000)
  const dandadanEps = buildMockEps(12, 9, 1400000)
  const kusuriyaEps = buildMockEps(24, 21, 1500000)
  const spyEps = buildMockEps(12, 7, 1600000)
  const haikyuuEps = buildMockEps(22, 10, 1700000)

  return {
    user: {
      id: 'tsugumi_dev',
      name: '冴えない彼女',
      avatar: '/covers/c02.jpg',
      url: '/user/tsugumi_dev',
      isLoggedIn: true,
      gh: 'devmockgh',
      notifyCount: 2,
    },
    watching: [
      {
        id: '400602',
        title: '葬送的芙莉莲',
        titleJp: '葬送のフリーレン',
        cover: '/covers/frieren.jpg',
        type: 'anime',
        watchedCount: 18,
        totalCount: 28,
        isOnAir: true,
        nextEp: { id: '1227019', code: '19', title: '周密的计划' },
        episodes: frierenEps,
      },
      {
        id: '414467',
        title: '迷宫饭',
        titleJp: 'ダンジョン飯',
        cover: '/covers/meshi.jpg',
        type: 'anime',
        watchedCount: 15,
        totalCount: 24,
        isOnAir: true,
        nextEp: { id: '1300016', code: '16', title: '清扫者' },
        episodes: meshiEps,
      },
      {
        id: '467461',
        title: '胆大党',
        titleJp: 'ダンダダン',
        cover: '/covers/dandadan.jpg',
        type: 'anime',
        watchedCount: 9,
        totalCount: 12,
        isOnAir: true,
        nextEp: { id: '1400010', code: '10', title: '你见过家畜解剖吗' },
        episodes: dandadanEps,
      },
      {
        id: '424663',
        title: '药屋少女的呢喃',
        titleJp: '薬屋のひとりごと',
        cover: '/covers/kusuriya.jpg',
        type: 'anime',
        watchedCount: 21,
        totalCount: 24,
        isOnAir: false,
        nextEp: { id: '1500022', code: '22', title: '蓝色蔷薇' },
        episodes: kusuriyaEps,
      },
      {
        id: '485936',
        title: '孤独摇滚！',
        titleJp: 'ぼっち・ざ・ろっく！',
        cover: '/covers/bocchi.jpg',
        type: 'anime',
        watchedCount: 10,
        totalCount: 12,
        isOnAir: false,
        nextEp: { id: '1600008', code: '11', title: '十二进制的黄昏' },
        episodes: spyEps,
      },
      {
        id: '305429',
        title: '败犬女主太多了！',
        titleJp: '負けヒロインが多すぎる！',
        cover: '/covers/makeine.jpg',
        type: 'book',
        watchedCount: 6,
        totalCount: 8,
        isOnAir: false,
        episodes: [],
        volsWatched: 6,
        volsTotal: 8,
      },
      {
        id: '490112',
        title: '排球少年！！新的征程',
        titleJp: 'ハイキュー!!',
        cover: '/covers/c16.jpg',
        type: 'anime',
        watchedCount: 10,
        totalCount: 22,
        isOnAir: true,
        nextEp: { id: '1700011', code: '11', title: '月光与决断' },
        episodes: haikyuuEps,
      },
      {
        id: '975',
        title: '航海王',
        titleJp: 'ONE PIECE',
        cover: '/covers/c01.jpg',
        type: 'anime',
        watchedCount: 118,
        totalCount: 1155,
        isOnAir: true,
        nextEp: { id: '1924', code: '119', title: '豪剑的秘密' },
        episodes: [],
      },
      {
        id: '502801',
        title: '隐喻幻想：ReFantazio',
        titleJp: 'メタファー：リファンタジオ',
        cover: '/covers/c10.jpg',
        type: 'game',
        watchedCount: 1,
        totalCount: 1,
        isOnAir: false,
        episodes: [],
      },
    ],
    todayWeekday: 3,
    calendar: {
      1: [
        { id: '400602', title: '葬送的芙莉莲', titleJp: '葬送のフリーレン', cover: '/covers/c03.jpg', score: 8.5, following: true, weekday: 1 },
        { id: '424663', title: '药屋少女的呢喃', titleJp: '薬屋のひとりごと', cover: '/covers/c04.jpg', score: 8.3, following: true, weekday: 1 },
        { id: '501001', title: '青之驱魔师 终夜篇', titleJp: '青の祓魔師', cover: '/covers/c05.jpg', score: 7.4, following: false, weekday: 1 },
      ],
      2: [
        { id: '467461', title: '胆大党', titleJp: 'ダンダダン', cover: '/covers/c06.jpg', score: 8.2, following: true, weekday: 2 },
        { id: '501002', title: '地狱乐 第二季', titleJp: '地獄楽', cover: '/covers/c07.jpg', score: 7.6, following: false, weekday: 2 },
      ],
      3: [
        { id: '414467', title: '迷宫饭', titleJp: 'ダンジョン飯', cover: '/covers/c08.jpg', score: 8.5, following: true, weekday: 3 },
        { id: '400602', title: '葬送的芙莉莲', titleJp: '葬送のフリーレン', cover: '/covers/c03.jpg', score: 8.5, following: true, weekday: 3 },
        { id: '501003', title: '我推的孩子 第三季', titleJp: '【推しの子】', cover: '/covers/c09.jpg', score: 7.8, following: false, weekday: 3 },
        { id: '501004', title: '摇曳露营△ 第四季', titleJp: 'ゆるキャン△', cover: '/covers/c11.jpg', score: 8.1, following: false, weekday: 3 },
        { id: '501005', title: '孤独摇滚！总集篇', titleJp: 'ぼっち・ざ・ろっく！', cover: '/covers/c15.jpg', score: 8.4, following: false, weekday: 3 },
        { id: '501006', title: '链锯人 蕾塞篇', titleJp: 'チェンソーマン レゼ篇', cover: '/covers/c17.jpg', score: 8.6, following: false, weekday: 3 },
      ],
      4: [
        { id: '501007', title: '咒术回战 死灭回游', titleJp: '呪術廻戦', cover: '/covers/c12.jpg', score: 7.7, following: false, weekday: 4 },
        { id: '501008', title: '蓝色监狱 第二季', titleJp: 'ブルーロック', cover: '/covers/c13.jpg', score: 7.2, following: false, weekday: 4 },
      ],
      5: [
        { id: '485936', title: '间谍过家家 第三季', titleJp: 'SPY×FAMILY', cover: '/covers/c14.jpg', score: 8.0, following: true, weekday: 5 },
      ],
      6: [
        { id: '490112', title: '排球少年！！新的征程', titleJp: 'ハイキュー!!', cover: '/covers/c16.jpg', score: 8.6, following: true, weekday: 6 },
      ],
      7: [
        { id: '501009', title: '赛博朋克：边缘行者 重映', titleJp: 'Cyberpunk: Edgerunners', cover: '/covers/c19.jpg', score: 8.6, following: false, weekday: 7 },
        { id: '501010', title: '鬼灭之刃 无限城篇', titleJp: '鬼滅の刃', cover: '/covers/c20.jpg', score: 8.3, following: false, weekday: 7 },
      ],
    },
    timeline: [
      {
        id: 'tml_1',
        user: { id: 'xban', name: 'XBan', avatar: '/covers/c21.jpg', url: '/user/xban' },
        action: '看过',
        targetText: 'ep.18 一级魔法使选拔测验',
        targetUrl: '/ep/1227018',
        comment: '斋藤圭一郎对公路片留白节奏的把控太稳了，考试篇群像切入也毫不生硬。',
        time: '14 分钟前',
        subject: {
          id: '400602',
          title: '葬送的芙莉莲',
          subtitle: '葬送のフリーレン',
          url: '/subject/400602',
          cover: '/covers/c03.jpg',
          info: '28话 / 2023年9月29日 / 斎藤圭一郎 / 山田鐘人・アベツカサ',
          score: '8.5',
          votes: '(36998)',
        },
      },
      {
        id: 'tml_2',
        user: { id: 'minex', name: '冬萤', avatar: '/covers/c22.jpg', url: '/user/minex' },
        action: '在看',
        targetText: '迷宫饭',
        targetUrl: '/subject/414467',
        comment: 'TRIGGER 把九井谅子老师生态细节的说服力完完整整端上桌了。',
        time: '42 分钟前',
        subject: {
          id: '414467',
          title: '迷宫饭',
          subtitle: 'ダンジョン飯',
          url: '/subject/414467',
          cover: '/covers/c08.jpg',
          info: '24话 / 2024年1月4日 / 宮島善博 / 九井諒子',
          score: '8.5',
          votes: '(28410)',
        },
      },
      {
        id: 'tml_3',
        user: { id: 'kuro', name: '空山君', avatar: '/covers/c23.jpg', url: '/user/kuro' },
        action: '读过',
        targetText: '葬送的芙莉莲 第 13 卷',
        targetUrl: '/subject/305429',
        comment: '',
        time: '2 小时前',
      },
      {
        id: 'tml_4',
        user: { id: 'haru', name: 'Haruka', avatar: '/covers/c41.jpg', url: '/user/haru' },
        action: '看过',
        targetText: 'ep.10 你见过家畜解剖吗',
        targetUrl: '/ep/1400010',
        comment: 'Science SARU 这集色调突变真是神来之笔。',
        time: '3 小时前',
      },
      {
        id: 'tml_5',
        user: { id: 'neo', name: 'neo', avatar: '/covers/c42.jpg', url: '/user/neo' },
        action: '在玩',
        targetText: '隐喻幻想：ReFantazio',
        targetUrl: '/subject/502801',
        comment: '转职阿基态系统比想象中耐刷得多。',
        time: '5 小时前',
      },
      {
        id: 'tml_6',
        user: { id: 'lipu', name: 'lipu_314', avatar: '/covers/c39.jpg', url: '/user/u1' },
        action: '看过',
        targetText: 'ep.21 猫猫与壬氏',
        targetUrl: '/ep/1500021',
        comment: '',
        time: '昨天',
      },
      {
        id: 'tml_7',
        user: { id: 'yunli', name: '云栗', avatar: '/covers/c25.jpg', url: '/user/2' },
        action: '听过',
        targetText: 'Frieren Original Soundtrack',
        targetUrl: '/subject/456693',
        comment: 'Zoltraak 交响编曲百听不厌。',
        time: '昨天',
      },
      {
        id: 'tml_8',
        user: { id: 'yunli', name: '云栗', avatar: '/covers/c25.jpg', url: '/user/2' },
        action: '将',
        targetText: '冬萤',
        targetUrl: '/user/minex',
        actionSuffix: '加为了好友',
        comment: '',
        time: '昨天',
      },
    ],
    groupTopics: [
      { id: 'g1', title: '10年前，我不会想到自己至今还没补完这些名作', url: '/group/topic/457144', replies: 59, sourceTitle: '靠谱人生茶话会', sourceUrl: '/group/boring', kind: 'group', user: { name: 'みたいなっ', avatar: '/covers/c24.jpg', url: '/user/1' } },
      { id: 'g2', title: '聊聊你心目中分镜演出与配乐结合最神的一集单集', url: '/group/topic/457132', replies: 84, sourceTitle: '补旧番', sourceUrl: '/group/补旧番', kind: 'group', user: { name: '云栗', avatar: '/covers/c25.jpg', url: '/user/2' } },
      { id: 'g3', title: '社区化开发 UI/UX 改造：什么样的点格子体验最顺手？', url: '/group/topic/468784', replies: 36, sourceTitle: '番组开发', sourceUrl: '/group/dev', kind: 'group', user: { name: 'Sai', avatar: '/covers/c26.jpg', url: '/user/sai' } },
      { id: 'g4', title: '锐评所有价位的桌面阅读灯与自动铅笔', url: '/group/topic/457137', replies: 24, sourceTitle: '靠谱人生茶话会', sourceUrl: '/group/boring', kind: 'group', user: { name: 'Nijū', avatar: '/covers/c27.jpg', url: '/user/4' } },
      { id: 'g5', title: '大家在补长篇漫画时会按卷标记还是按话标记？', url: '/group/topic/457150', replies: 47, sourceTitle: '读书会', sourceUrl: '/group/book', kind: 'group', user: { name: '青叶', avatar: '/covers/c21.jpg', url: '/user/7' } },
      { id: 'g6', title: '盘点那些剧场版作画资源溢出到离谱的桥段', url: '/group/topic/457161', replies: 92, sourceTitle: '作画研究', sourceUrl: '/group/sakuga', kind: 'group', user: { name: '冬萤', avatar: '/covers/c22.jpg', url: '/user/8' } },
      { id: 'g7', title: '今年听过最耐听的一张动画 OST 是哪张？', url: '/group/topic/457172', replies: 31, sourceTitle: '音乐鉴赏', sourceUrl: '/group/music', kind: 'group', user: { name: '空山君', avatar: '/covers/c23.jpg', url: '/user/9' } },
      { id: 'g8', title: 'JRPG 黄金时代的地图箱庭感还能在现代复现吗', url: '/group/topic/457183', replies: 65, sourceTitle: '游戏综合', sourceUrl: '/group/game', kind: 'group', user: { name: 'Haruka', avatar: '/covers/c41.jpg', url: '/user/10' } },
    ],
    subjectTopics: [
      { id: 's1', title: '监督在前半季的静态空镜是否参考了《虫师》？', url: '/subject/topic/27241', replies: 41, sourceTitle: '葬送のフリーレン', sourceUrl: '/subject/400602', kind: 'subject', user: { name: '妄想人', avatar: '/covers/c28.jpg', url: '/user/5' } },
      { id: 's2', title: '九井谅子的地下城生态闭环设计到底有多严密', url: '/subject/topic/32440', replies: 67, sourceTitle: 'ダンジョン飯', sourceUrl: '/subject/414467', kind: 'subject', user: { name: '小喋日和', avatar: '/covers/c29.jpg', url: '/user/6' } },
      { id: 's3', title: '第 7 话高速婆婆追逐战的背动分镜逐帧拆解', url: '/subject/topic/35102', replies: 53, sourceTitle: 'ダンダダン', sourceUrl: '/subject/467461', kind: 'subject', user: { name: 'XBan', avatar: '/covers/c21.jpg', url: '/user/xban' } },
      { id: 's4', title: '猫猫在后宫篇埋下的草蛇灰线汇总（含小说对照）', url: '/subject/topic/33819', replies: 29, sourceTitle: '薬屋のひとりごと', sourceUrl: '/subject/424663', kind: 'subject', user: { name: 'lipu_314', avatar: '/covers/c39.jpg', url: '/user/u1' } },
      { id: 's5', title: 'Live 演出实拍转描与三渲二机位调度的融合', url: '/subject/topic/31088', replies: 76, sourceTitle: 'ぼっち・ざ・ろっく！', sourceUrl: '/subject/485936', kind: 'subject', user: { name: 'minex', avatar: '/covers/c40.jpg', url: '/user/u2' } },
      { id: 's6', title: '八奈见杏菜的人物弧光为什么比传统青梅更讨喜', url: '/subject/topic/36012', replies: 44, sourceTitle: '負けヒロインが多すぎる！', sourceUrl: '/subject/305429', kind: 'subject', user: { name: 'neo', avatar: '/covers/c42.jpg', url: '/user/u3' } },
      { id: 's7', title: '垃圾场决战一镜到底主观视角的声音设计细节', url: '/subject/topic/36490', replies: 38, sourceTitle: 'ハイキュー!!', sourceUrl: '/subject/490112', kind: 'subject', user: { name: 'ALL FOR ONE', avatar: '/covers/c43.jpg', url: '/user/u4' } },
      { id: 's8', title: '一级魔法使选拔篇各考官实力梯队与魔法体系考据', url: '/subject/topic/29079', replies: 128, sourceTitle: '葬送のフリーレン', sourceUrl: '/subject/400602', kind: 'subject', user: { name: '二次元大王', avatar: '/covers/c30.jpg', url: '/user/u5' } },
    ],
    featured: [
      { id: '400602', title: '葬送的芙莉莲', cover: '/covers/frieren.jpg', category: '动画', watchers: '36998 人关注' },
      { id: '414467', title: '迷宫饭', cover: '/covers/meshi.jpg', category: '动画', watchers: '28410 人关注' },
      { id: '467461', title: '胆大党', cover: '/covers/dandadan.jpg', category: '动画', watchers: '21504 人关注' },
      { id: '424663', title: '药屋少女的呢喃', cover: '/covers/kusuriya.jpg', category: '动画', watchers: '24890 人关注' },
      { id: '305429', title: '败犬女主太多了！', cover: '/covers/makeine.jpg', category: '书籍', watchers: '9420 人阅读' },
      { id: '510011', title: '芙莉莲原作漫画', cover: '/covers/c18.jpg', category: '书籍', watchers: '15800 人阅读' },
      { id: '502801', title: '暗喻幻想：ReFantazio', cover: '/covers/c10.jpg', category: '游戏', watchers: '6830 人在玩' },
      { id: '510021', title: '塞尔达传说 王国之泪', cover: '/covers/c05.jpg', category: '游戏', watchers: '14200 人玩过' },
      { id: '456693', title: 'Frieren Original Soundtrack', cover: '/covers/c38.jpg', category: '音乐', watchers: '4120 人想听' },
      { id: '510031', title: '结束乐队 同名专辑', cover: '/covers/bocchi.jpg', category: '音乐', watchers: '19300 人听过' },
      { id: '510041', title: '重启人生', cover: '/covers/c11.jpg', category: '三次元', watchers: '8900 人看过' },
    ],
    announcements: [
      { date: '2026.08.15', title: '社区化开发 UI 设计师招募', url: '/group/topic/468784' },
      { date: '2026.03.08', title: 'Bangumi 娘 & 布莱克·樱超进化 / 动态表情', url: '/group/topic/454188' },
      { date: '2025.09.06', title: 'Introducing Bangumi 番组计划 Riff', url: '/group/topic/434630' },
    ],
  }
}

export function createDevMockSubject(id = '400602'): SubjectPageData {
  const eps = buildMockEps(28, 18, 1227000)
  eps.push(
    { id: '1284023', sort: 1, code: '01', cat: 'OP', titleCn: '勇者', titleJp: '勇者 - YOASOBI', airDate: '2023-09-29', duration: '01:30', comments: 19, status: 'watched', url: '/ep/1284023' },
    { id: '1284024', sort: 2, code: '02', cat: 'OP', titleCn: '晴る', titleJp: '晴る - ヨルシカ', airDate: '2024-01-05', duration: '01:30', comments: 34, status: 'air', url: '/ep/1284024' },
    { id: '1284025', sort: 1, code: '01', cat: 'ED', titleCn: 'Anytime Anywhere', titleJp: 'Anytime Anywhere - milet', airDate: '2023-09-29', duration: '01:30', comments: 28, status: 'watched', url: '/ep/1284025' },
  )

  const mockMetaById: Record<string, { cn: string, jp: string, cover: string, studio: string }> = {
    '400602': { cn: '葬送的芙莉莲', jp: '葬送のフリーレン', cover: '/covers/frieren.jpg', studio: 'MADHOUSE' },
    '414467': { cn: '迷宫饭', jp: 'ダンジョン飯', cover: '/covers/meshi.jpg', studio: 'TRIGGER' },
    '467461': { cn: '胆大党', jp: 'ダンダダン', cover: '/covers/dandadan.jpg', studio: 'Science SARU' },
    '424663': { cn: '药屋少女的呢喃', jp: '薬屋のひとりごと', cover: '/covers/kusuriya.jpg', studio: 'TOHO × OLM' },
    '485936': { cn: '孤独摇滚！', jp: 'ぼっち・ざ・ろっく！', cover: '/covers/bocchi.jpg', studio: 'CloverWorks' },
    '305429': { cn: '败犬女主太多了！', jp: '負けヒロインが多すぎる！', cover: '/covers/makeine.jpg', studio: '小学館' },
    '490112': { cn: '排球少年！！新的征程', jp: 'ハイキュー!!', cover: '/covers/c16.jpg', studio: 'Production I.G' },
    '975': { cn: '航海王', jp: 'ONE PIECE', cover: '/covers/c01.jpg', studio: '東映アニメーション' },
    '502801': { cn: '隐喻幻想：ReFantazio', jp: 'メタファー：リファンタジオ', cover: '/covers/c10.jpg', studio: 'Studio Zero' },
  }
  const curMeta = mockMetaById[id] || mockMetaById['400602']

  const infobox: InfoboxField[] = [
    { label: '中文名', value: curMeta.cn, links: [] },
    { label: '话数', value: id === '414467' ? '24' : '28', links: [] },
    { label: '放送开始', value: id === '414467' ? '2024年1月4日' : '2023年9月29日', links: [] },
    { label: '放送星期', value: '星期五', links: [] },
    { label: '原作', value: '山田鐘人・アベツカサ', links: [] },
    { label: '导演', value: '斎藤圭一郎', links: [{ text: '斎藤圭一郎', href: '/person/31113' }] },
    { label: '系列构成', value: '鈴木智尋', links: [{ text: '鈴木智尋', href: '/person/19147' }] },
    { label: '人物设定', value: '長澤礼子', links: [{ text: '長澤礼子', href: '/person/28040' }] },
    { label: '音乐', value: 'Evan Call', links: [{ text: 'Evan Call', href: '/person/20118' }] },
    { label: '动画制作', value: curMeta.studio, links: [] },
    { label: '分镜', value: '斎藤圭一郎(1,9)、藤本航己(9,19)、岩澤亨(3,26)、川尻善昭(6)、北川朋哉(2)', links: [{ text: '斎藤圭一郎', href: '/person/31113' }, { text: '藤本航己', href: '/person/42100' }] },
    { label: '演出', value: '斎藤圭一郎(1)、北川朋哉(2,14)、原科大樹(5)、藤本航己(9,19)、森公太(11)', links: [] },
    { label: '总作画监督', value: '長澤礼子、高瀬丸、小嶋慶祐', links: [] },
    { label: '作画监督', value: '高瀬丸、辻彩夏、澤田英彦、廣江啓輔、吉原達矢(9)', links: [] },
    { label: '原画', value: '藤本航己、吉原達矢、岩澤亨、伍柏諭、小林恵祐、豊田暁子、佐藤利幸', links: [] },
    { label: '第二原画', value: '高木晴美、中村真由美、山崎杏理、青木香菜、林怡君', links: [] },
    { label: '摄影监督', value: '伏原あかね', links: [] },
  ]

  return {
    id,
    titleCn: curMeta.cn,
    titleJp: curMeta.jp,
    typeTag: 'TV',
    category: 'anime',
    cover: curMeta.cover,
    summary: '魔法使芙莉莲和勇者辛美尔等人一起，历经十年的冒险之后击败了魔王，为世界带来了和平。\n身为能活上一千多年的精灵族，她于是和辛美尔等人约定再次相见后，踏上了独自一人的旅途。\n自那以后 50 年过去，芙莉莲前往拜访辛美尔，却目睹他迎来衰老与死亡。痛感自己以往没能“知晓人心”的芙莉莲，再度踏上了收集魔法与追寻记忆的北方旅途。',
    infobox,
    structuredInfobox: structureInfobox(infobox, 'anime', 'TV'),
    tags: [
      { name: '治愈', count: 8202, url: '/anime/tag/治愈' },
      { name: '公路片', count: 6586, url: '/anime/tag/公路片' },
      { name: '奇幻', count: 6520, url: '/anime/tag/奇幻' },
      { name: 'MADHouse', count: 6104, url: '/anime/tag/MADHouse' },
      { name: '漫画改', count: 5947, url: '/anime/tag/漫画改' },
      { name: '斋藤圭一郎', count: 4312, url: '/anime/tag/斋藤圭一郎' },
      { name: '2023年10月', count: 3890, url: '/anime/tag/2023年10月' },
      { name: 'EvanCall', count: 2410, url: '/anime/tag/EvanCall' },
      { name: 'TV', count: 2180, url: '/anime/tag/TV' },
      { name: '漫改', count: 1840, url: '/anime/tag/漫改' },
      { name: '日常', count: 1620, url: '/anime/tag/日常' },
      { name: '冒险', count: 1495, url: '/anime/tag/冒险' },
      { name: '催泪', count: 1120, url: '/anime/tag/催泪' },
      { name: '精灵', count: 980, url: '/anime/tag/精灵' },
      { name: '魔法', count: 910, url: '/anime/tag/魔法' },
    ],
    rating: {
      score: 8.5,
      totalVotes: 36998,
      rank: 43,
      label: '神作',
      buckets: [
        { score: 10, count: 7551, percent: 57.8 },
        { score: 9, count: 13075, percent: 100 },
        { score: 8, count: 10753, percent: 82.2 },
        { score: 7, count: 3797, percent: 29.0 },
        { score: 6, count: 1124, percent: 8.6 },
        { score: 5, count: 364, percent: 2.8 },
        { score: 4, count: 142, percent: 1.5 },
        { score: 3, count: 68, percent: 1.0 },
        { score: 2, count: 39, percent: 0.8 },
        { score: 1, count: 85, percent: 1.1 },
      ],
    },
    friendRating: {
      score: 8.7,
      label: '神作',
      countText: '24 人评分',
      href: `/subject/${id}/collections?filter=friends`,
    },
    collection: {
      interest: '3',
      rating: 9,
      tags: '公路片 奇幻 MADHOUSE',
      comment: '情绪克制但后劲绵长，Evan Call 的配乐把时间流逝的颗粒感衬托到了极致。',
      privacy: false,
    },
    collectionStats: {
      wish: 7299,
      collect: 56312,
      doing: 11958,
      onHold: 2104,
      dropped: 789,
    },
    episodes: eps,
    hasMoreEpsOnSubpage: false,
    characters: [
      { id: '86246', name: 'フリーレン', nameCn: '芙莉莲', role: '主角', avatar: '/covers/c30.jpg', cvName: '種﨑敦美', cvUrl: '/person/7575', commentCount: '+175' },
      { id: '86247', name: 'フェルン', nameCn: '菲伦', role: '主角', avatar: '/covers/c31.jpg', cvName: '市ノ瀬加那', cvUrl: '/person/31131', commentCount: '+142' },
      { id: '86248', name: 'シュタルク', nameCn: '休塔尔克', role: '主角', avatar: '/covers/c32.jpg', cvName: '小林千晃', cvUrl: '/person/33503', commentCount: '+96' },
      { id: '86249', name: 'ヒンメル', nameCn: '辛美尔', role: '配角', avatar: '/covers/c33.jpg', cvName: '岡本信彦', cvUrl: '/person/4950', commentCount: '+188' },
      { id: '86250', name: 'ハイター', nameCn: '海塔', role: '配角', avatar: '/covers/c34.jpg', cvName: '東地宏樹', cvUrl: '/person/4657', commentCount: '+45' },
      { id: '86251', name: 'アイゼン', nameCn: '艾泽', role: '配角', avatar: '/covers/c35.jpg', cvName: '上田燿司', cvUrl: '/person/4658', commentCount: '+39' },
      { id: '129041', name: 'ゼーリエ', nameCn: '赛丽艾', role: '配角', avatar: '/covers/c24.jpg', cvName: '伊瀬茉莉也', cvUrl: '/person/4769', commentCount: '+83' },
      { id: '129042', name: 'ユーベル', nameCn: '尤蓓尔', role: '配角', avatar: '/covers/c25.jpg', cvName: '長谷川育美', cvUrl: '/person/30901', commentCount: '+112' },
    ],
    relations: [
      { id: '515759', relation: '续集', title: '葬送のフリーレン 第2期', titleCn: '葬送的芙莉莲 第二季', cover: '/covers/c36.jpg' },
      { id: '305429', relation: '书籍', title: '葬送のフリーレン', titleCn: '葬送的芙莉莲 原作漫画', cover: '/covers/c18.jpg' },
      { id: '459283', relation: '衍生', title: '葬送のフリーレン ～●●の魔法～', titleCn: '迷你动画 ～●●的魔法～', cover: '/covers/c37.jpg' },
      { id: '456693', relation: '原声集', title: 'Original Soundtrack', titleCn: '原声音乐集', cover: '/covers/c38.jpg' },
    ],
    comments: [
      { id: 'c1', user: { id: 'u1', name: 'lipu_314', avatar: '/covers/c39.jpg', url: '/user/u1' }, stars: 9, statusText: '看过', time: '35 分钟前', content: '今年最让人静下心来细品的一部半年番，回忆杀和当下的互文每次都稳稳戳中泪点。' },
      { id: 'c2', user: { id: 'u2', name: 'minex', avatar: '/covers/c40.jpg', url: '/user/u2' }, stars: 10, statusText: '看过', time: '2 小时前', content: '阿乌拉篇到一级魔法使测验篇的动作戏作画密度简直奢侈，文戏武戏双开花。' },
      { id: 'c3', user: { id: 'u3', name: 'Haruka', avatar: '/covers/c41.jpg', url: '/user/u3' }, stars: 8, statusText: '在看', time: '5 小时前', content: '日常冷幽默的节奏太舒服了，菲伦鼓脸百看不厌。' },
      { id: 'c4', user: { id: 'yunli', name: '云栗', avatar: '/covers/c25.jpg', url: '/user/2' }, stars: 9, statusText: '看过', time: '昨天', content: '斋藤圭一郎在生活流小动作上的刻画太细腻了，穿大衣、擦法杖都能看出人物性格。' },
      { id: 'c5', user: { id: 'kuro', name: '空山君', avatar: '/covers/c23.jpg', url: '/user/kuro' }, stars: 9, statusText: '看过', time: '2 天前', content: '第14话镜莲华戒指那一段分镜与配乐简直神仙下凡。' },
    ],
    reviews: [
      { id: 'r1', title: '重看芙莉莲：在勇者死后的世界里，我们如何丈量漫长的告别', url: '/blog/382180', excerpt: '距离第一集两小时特别篇播出已经过去许久，本作最独特的地方在于它把传统奇幻的终点当成起点，用近乎散文诗的笔触拆解记忆的重量...', authorName: '冬萤', authorUrl: '/user/863286', avatar: '/covers/c22.jpg', time: '2026-10-25', replies: '+18' },
      { id: 'r2', title: '从分镜调度与留白节奏聊斋藤圭一郎班底如何重塑公路奇幻', url: '/blog/384912', excerpt: '对比漫画原作偏冷峻的四格化分镜，动画组加入了大量承载时间流逝感的自然空镜与无台词生活演技，使旅途具备了真正的呼吸感...', authorName: '青叶', authorUrl: '/user/7', avatar: '/covers/c21.jpg', time: '2026-11-04', replies: '+32' },
    ],
    boardTopics: [
      { title: '监督在前半季的静态空镜是否参考了《虫师》？', url: '/subject/topic/27241', authorName: '妄想人', authorUrl: '/user/186779', replies: '41', date: '2026-09-14' },
      { title: '一级魔法使选拔篇各考官实力梯队与魔法体系考据', url: '/subject/topic/29079', authorName: '二次元大王', authorUrl: '/user/759949', replies: '128', date: '2026-10-02' },
      { title: 'Evan Call 本作配器中凯尔特民谣乐器的使用整理', url: '/subject/topic/30115', authorName: '云栗', authorUrl: '/user/2', replies: '26', date: '2026-11-11' },
    ],
    whoWatches: [
      { name: 'neo', url: '/user/1298256', avatar: '/covers/c42.jpg', status: '52 分钟前看过', stars: 9 },
      { name: 'ALL FOR ONE', url: '/user/1128236', avatar: '/covers/c43.jpg', status: '1 小时前在看', stars: 8 },
      { name: 'Nijū', url: '/user/4', avatar: '/covers/c27.jpg', status: '3 小时前看过', stars: 10 },
      { name: '小喋日和', url: '/user/6', avatar: '/covers/c29.jpg', status: '昨天想看' },
    ],
    recommendedIndices: [
      { id: '55040', title: '【TOP100】Bangumi 动画评分人数排行榜', url: '/index/55040', authorName: '你是自由的', authorUrl: '/user/572404', avatar: '/covers/c26.jpg' },
      { id: '51908', title: '新世纪慢节奏公路奇幻与旅途叙事佳作选', url: '/index/51908', authorName: '冬萤', authorUrl: '/user/863286', avatar: '/covers/c22.jpg' },
    ],
    subNavLinks: [
      { label: '章节', href: `/subject/${id}/ep` },
      { label: '角色', href: `/subject/${id}/characters` },
      { label: '制作人员', href: `/subject/${id}/persons` },
      { label: '吐槽', href: `/subject/${id}/comments` },
      { label: '长评', href: `/subject/${id}/reviews` },
      { label: '讨论版', href: `/subject/${id}/board` },
      { label: '透视', href: `/subject/${id}/stats` },
    ],
    user: {
      id: 'tsugumi_dev',
      name: '冴えない彼女',
      avatar: '/covers/c02.jpg',
      url: '/user/tsugumi_dev',
      isLoggedIn: true,
      gh: 'devmockgh',
      notifyCount: 2,
    },
  }
}

export function createDevMockMyTimeline(): TimelineEntry[] {
  return [
    {
      id: 'mt_1',
      dateHeader: '今天',
      user: { id: 'tsugumi_dev', name: '冴えない彼女', avatar: '/covers/c02.jpg', url: '/user/tsugumi_dev' },
      action: '看过',
      targetText: 'ep.18 一级魔法使选拔测验',
      targetUrl: '/ep/1227018',
      comment: '',
      time: '18 分钟前',
      subject: {
        id: '400602',
        title: '葬送的芙莉莲',
        subtitle: '葬送のフリーレン',
        url: '/subject/400602',
        cover: '/covers/c03.jpg',
        info: '28话 / 2023年9月29日',
        score: '8.5',
        votes: '(36998)',
      },
    },
    {
      id: 'mt_2',
      user: { id: 'tsugumi_dev', name: '冴えない彼女', avatar: '/covers/c02.jpg', url: '/user/tsugumi_dev' },
      action: '在看',
      targetText: '迷宫饭',
      targetUrl: '/subject/414467',
      stars: 9,
      comment: '地下城生态设定与料理节奏极佳。',
      time: '3 小时前',
      subject: {
        id: '414467',
        title: '迷宫饭',
        subtitle: 'ダンジョン飯',
        url: '/subject/414467',
        cover: '/covers/c08.jpg',
        info: '24话 / TRIGGER',
        score: '8.5',
        votes: '(28410)',
      },
    },
    {
      id: 'mt_3',
      dateHeader: '昨天',
      user: { id: 'tsugumi_dev', name: '冴えない彼女', avatar: '/covers/c02.jpg', url: '/user/tsugumi_dev' },
      action: '看过',
      targetText: 'ep.9 断头台阿乌拉',
      targetUrl: '/ep/1227009',
      comment: '',
      time: '1 天前',
      subject: {
        id: '400602',
        title: '葬送的芙莉莲',
        subtitle: '葬送のフリーレン',
        url: '/subject/400602',
        cover: '/covers/c03.jpg',
        info: '28话 / MADHOUSE',
        score: '8.5',
        votes: '(36998)',
      },
    },
    {
      id: 'mt_4',
      user: { id: 'tsugumi_dev', name: '冴えない彼女', avatar: '/covers/c02.jpg', url: '/user/tsugumi_dev' },
      action: '创建了新目录',
      targetText: '演出与分镜值得反复拉片的神回整理',
      targetUrl: '/index/105856',
      comment: '按单集演出与原画整理',
      time: '3 天前',
    },
    {
      id: 'mt_5',
      user: { id: 'tsugumi_dev', name: '冴えない彼女', avatar: '/covers/c02.jpg', url: '/user/tsugumi_dev' },
      action: '看过',
      targetText: '孤独摇滚！',
      targetUrl: '/subject/485936',
      stars: 9,
      comment: '下北泽 Live 演出分镜张力拉满。',
      time: '4 天前',
      subject: {
        id: '485936',
        title: '孤独摇滚！',
        subtitle: 'ぼっち・ざ・ろっく！',
        url: '/subject/485936',
        cover: '/covers/bocchi.jpg',
        info: '12话 / CloverWorks',
        score: '8.4',
        votes: '(31200)',
      },
    },
    {
      id: 'mt_6',
      user: { id: 'tsugumi_dev', name: '冴えない彼女', avatar: '/covers/c02.jpg', url: '/user/tsugumi_dev' },
      action: '读过',
      targetText: '败犬女主太多了！ 第 6 卷',
      targetUrl: '/subject/305429',
      comment: '田径部篇节奏一气呵成。',
      time: '6 天前',
    },
    {
      id: 'mt_7',
      user: { id: 'tsugumi_dev', name: '冴えない彼女', avatar: '/covers/c02.jpg', url: '/user/tsugumi_dev' },
      action: '看过',
      targetText: 'ep.21 猫猫与壬氏',
      targetUrl: '/ep/1500021',
      comment: '',
      time: '1 周前',
      subject: {
        id: '424663',
        title: '药屋少女的呢喃',
        subtitle: '薬屋のひとりごと',
        url: '/subject/424663',
        cover: '/covers/kusuriya.jpg',
        info: '24话 / OLM',
        score: '8.3',
        votes: '(24890)',
      },
    },
  ]
}

export function createDevMockBrowser(fullUrl: string): BrowserPageData {
  const parsed = new URL(fullUrl, 'https://bgm.tv')
  const pathname = parsed.pathname
  const sp = parsed.searchParams
  const pageNum = Math.max(1, Number.parseInt(sp.get('page') || '1', 10) || 1)

  const channelMatch = pathname.match(/^\/(anime|book|music|game|real)\/(browser|chart|tag)(?:\/(.*))?$/)
  const searchMatch = pathname.match(/^\/(subject_search|mono_search)\/([^/?#]+)/)
  const devUser = {
    id: 'tsugumi_dev',
    name: '冴えない彼女',
    avatar: '/covers/c02.jpg',
    url: '/user/tsugumi_dev',
    gh: 'dev_gh_token',
    notifyCount: 0,
    isLoggedIn: true,
  }

  const baseItems: BrowserSubjectItem[] = [
    {
      id: '265',
      titleCn: '新世纪福音战士',
      titleJp: '新世紀エヴァンゲリオン',
      cover: '/covers/c01.jpg',
      category: 'anime',
      rank: 1,
      score: 8.9,
      votes: 31280,
      info: '26话 / 1995年10月4日 / 庵野秀明 / GAINAX、タツノコプロ',
      infoParts: ['26话', '1995年10月4日', '庵野秀明', 'GAINAX、タツノコプロ'],
      collected: true,
      collectTag: '看过',
      myStars: 10,
    },
    {
      id: '253',
      titleCn: '星际牛仔',
      titleJp: 'カウボーイビバップ',
      cover: '/covers/c02.jpg',
      category: 'anime',
      rank: 2,
      score: 9.1,
      votes: 24912,
      info: '26话 / 1998年4月3日 / 渡辺信一郎 / SUNRISE',
      infoParts: ['26话', '1998年4月3日', '渡辺信一郎', 'SUNRISE'],
      collected: true,
      collectTag: '看过',
      myStars: 10,
    },
    {
      id: '400602',
      titleCn: '葬送的芙莉莲',
      titleJp: '葬送のフリーレン',
      cover: '/covers/c03.jpg',
      category: 'anime',
      rank: 3,
      score: 8.6,
      votes: 36998,
      info: '28话 / 2023年9月29日 / 斎藤圭一郎 / 山田鐘人、アベツカサ / MADHOUSE',
      infoParts: ['28话', '2023年9月29日', '斎藤圭一郎', 'MADHOUSE'],
      collected: true,
      collectTag: '在看',
      myStars: 9,
    },
    {
      id: '414467',
      titleCn: '迷宫饭',
      titleJp: 'ダンジョン飯',
      cover: '/covers/c08.jpg',
      category: 'anime',
      rank: 18,
      score: 8.5,
      votes: 28410,
      info: '24话 / 2024年1月4日 / 宮島善博 / 九井諒子 / TRIGGER',
      infoParts: ['24话', '2024年1月4日', '宮島善博', 'TRIGGER'],
      collected: true,
      collectTag: '在看',
      myStars: 9,
    },
    {
      id: '467461',
      titleCn: '败犬女主太多了！',
      titleJp: '負けヒロインが多すぎる！',
      cover: '/covers/c12.jpg',
      category: 'anime',
      rank: 64,
      score: 8.1,
      votes: 26305,
      info: '12话 / 2024年7月13日 / 北川翔太郎 / 雨森たきび / A-1 Pictures',
      infoParts: ['12话', '2024年7月13日', '北川翔太郎', 'A-1 Pictures'],
      collected: true,
      collectTag: '在看',
      myStars: 8,
    },
    {
      id: '485936',
      titleCn: '少女乐队的呐喊',
      titleJp: 'ガールズバンドクライ',
      cover: '/covers/c15.jpg',
      category: 'anime',
      rank: 92,
      score: 7.9,
      votes: 22190,
      info: '13话 / 2024年4月5日 / 酒井和男 / 东映动画',
      infoParts: ['13话', '2024年4月5日', '酒井和男', '东映动画'],
      collected: false,
      collectTag: '',
      myStars: 0,
    },
    {
      id: '490112',
      titleCn: '鬼人幻灯抄',
      titleJp: '鬼人幻燈抄',
      cover: '/covers/c19.jpg',
      category: 'book',
      rank: 215,
      score: 8.3,
      votes: 1420,
      info: '14卷全 / 中西モトオ / 双葉社',
      infoParts: ['14卷全', '中西モトオ', '双葉社'],
      collected: true,
      collectTag: '在读',
      myStars: 8,
    },
    {
      id: '515759',
      titleCn: '暗喻幻想：ReFantazio',
      titleJp: 'メタファー：リファンタジオ',
      cover: '/covers/c21.jpg',
      category: 'game',
      rank: 88,
      score: 8.2,
      votes: 4820,
      info: 'RPG / 2024年10月11日 / Studio Zero / ATLUS',
      infoParts: ['RPG', '2024年10月11日', 'Studio Zero', 'ATLUS'],
      collected: false,
      collectTag: '',
      myStars: 0,
    },
  ]

  if (searchMatch) {
    const isMono = searchMatch[1] === 'mono_search'
    const kw = decodeURIComponent(searchMatch[2])
    const cat = sp.get('cat') || 'all'
    if (isMono) {
      return {
        kind: 'search-mono',
        url: fullUrl,
        title: `人物搜索「${kw}」`,
        channel: 'all',
        tagKeyword: '',
        searchKeyword: kw,
        searchCat: cat,
        searchScopes: [
          {
            title: '条目',
            options: [
              { label: '全部条目', href: `/subject_search/${encodeURIComponent(kw)}?cat=all`, active: false },
            ],
          },
          {
            title: '人物',
            options: [
              { label: '全部人物', href: `/mono_search/${encodeURIComponent(kw)}?cat=all`, active: cat === 'all' },
              { label: '虚构角色', href: `/mono_search/${encodeURIComponent(kw)}?cat=crt`, active: cat === 'crt' },
              { label: '现实人物', href: `/mono_search/${encodeURIComponent(kw)}?cat=prsn`, active: cat === 'prsn' },
            ],
          },
        ],
        sortOptions: [],
        facets: [],
        items: [],
        monoItems: [
          { id: '86246', kind: 'character', name: 'フリーレン', nameCn: '芙莉莲', avatar: '/covers/c30.jpg', url: '/character/86246', info: '性别: 女 / 种族: 精灵 / 魔法使', comments: '+175' },
          { id: '86247', kind: 'character', name: 'フェルン', nameCn: '菲伦', avatar: '/covers/c31.jpg', url: '/character/86247', info: '性别: 女 / 一级魔法使', comments: '+142' },
          { id: '31113', kind: 'person', name: '斎藤圭一郎', nameCn: '斋藤圭一郎', avatar: '/covers/c32.jpg', url: '/person/31113', info: '职业: 监督、演出、原画', comments: '+68' },
          { id: '7575', kind: 'person', name: '種﨑敦美', nameCn: '种崎敦美', avatar: '/covers/c33.jpg', url: '/person/7575', info: '职业: 声优 / 9月27日', comments: '+94' },
        ],
        tagCloud: [],
        pagination: { current: 1, totalText: '1 / 1', prevHref: '', nextHref: '', pages: [] },
        user: devUser,
      }
    }

    const filtered = baseItems.filter(it =>
      it.titleCn.toLowerCase().includes(kw.toLowerCase())
      || it.titleJp.toLowerCase().includes(kw.toLowerCase())
      || it.info.toLowerCase().includes(kw.toLowerCase()),
    )
    const rest = baseItems.filter(it => !filtered.includes(it))
    const items = [...filtered, ...rest]
    return {
      kind: 'search-subject',
      url: fullUrl,
      title: `搜索「${kw}」`,
      channel: 'all',
      tagKeyword: '',
      searchKeyword: kw,
      searchCat: cat,
      searchScopes: [
        {
          title: '条目',
          options: [
            { label: '全部条目', href: `/subject_search/${encodeURIComponent(kw)}?cat=all`, active: cat === 'all' },
            { label: '动画', href: `/subject_search/${encodeURIComponent(kw)}?cat=2`, active: cat === '2' },
            { label: '书籍', href: `/subject_search/${encodeURIComponent(kw)}?cat=1`, active: cat === '1' },
            { label: '音乐', href: `/subject_search/${encodeURIComponent(kw)}?cat=3`, active: cat === '3' },
            { label: '游戏', href: `/subject_search/${encodeURIComponent(kw)}?cat=4`, active: cat === '4' },
            { label: '三次元', href: `/subject_search/${encodeURIComponent(kw)}?cat=6`, active: cat === '6' },
          ],
        },
        {
          title: '人物',
          options: [
            { label: '角色与人物', href: `/mono_search/${encodeURIComponent(kw)}?cat=all`, active: false },
          ],
        },
      ],
      sortOptions: [],
      facets: [],
      items,
      monoItems: [],
      tagCloud: [],
      pagination: {
        current: pageNum,
        totalText: `${pageNum} / 3`,
        prevHref: '',
        nextHref: `${pathname}?cat=${cat}&page=2`,
        pages: [
          { label: '1', href: `${pathname}?cat=${cat}&page=1`, active: pageNum === 1 },
          { label: '2', href: `${pathname}?cat=${cat}&page=2`, active: pageNum === 2 },
        ],
      },
      user: devUser,
    }
  }

  const ch = (channelMatch?.[1] || 'anime') as Exclude<SubjectCategory, 'all'>
  const mode = channelMatch?.[2] || 'browser'
  const rest = channelMatch?.[3] || ''
  const sort = sp.get('sort') || 'rank'
  const channelLabelMap: Record<Exclude<SubjectCategory, 'all'>, string> = {
    anime: '动画',
    book: '书籍',
    music: '音乐',
    game: '游戏',
    real: '三次元',
  }

  if (mode === 'tag' && !rest) {
    return {
      kind: 'tag-index',
      url: fullUrl,
      title: `${channelLabelMap[ch]}热门标签`,
      channel: ch,
      tagKeyword: '',
      searchKeyword: '',
      searchCat: '',
      searchScopes: [],
      sortOptions: [],
      facets: [],
      items: [],
      monoItems: [],
      tagCloud: [
        { name: '治愈', count: 8202, href: `/${ch}/tag/治愈?sort=rank` },
        { name: '公路片', count: 6586, href: `/${ch}/tag/公路片?sort=rank` },
        { name: '奇幻', count: 6520, href: `/${ch}/tag/奇幻?sort=rank` },
        { name: '科幻', count: 5912, href: `/${ch}/tag/科幻?sort=rank` },
        { name: '原创', count: 5410, href: `/${ch}/tag/原创?sort=rank` },
        { name: '日常', count: 5120, href: `/${ch}/tag/日常?sort=rank` },
        { name: '悬疑', count: 4380, href: `/${ch}/tag/悬疑?sort=rank` },
        { name: 'MADHouse', count: 4102, href: `/${ch}/tag/MADHouse?sort=rank` },
        { name: '音乐', count: 3650, href: `/${ch}/tag/音乐?sort=rank` },
        { name: '青春', count: 3420, href: `/${ch}/tag/青春?sort=rank` },
        { name: '搞笑', count: 3180, href: `/${ch}/tag/搞笑?sort=rank` },
        { name: '群像', count: 2490, href: `/${ch}/tag/群像?sort=rank` },
      ],
      pagination: { current: 1, totalText: '', prevHref: '', nextHref: '', pages: [] },
      user: devUser,
    }
  }

  const tagKeyword = mode === 'tag' ? decodeURIComponent(rest.split('/')[0]) : ''
  const items = baseItems.map((it, idx) => ({
    ...it,
    category: ch,
    rank: (pageNum - 1) * 24 + idx + 1,
  }))

  return {
    kind: mode === 'tag' ? 'tag' : 'browser',
    url: fullUrl,
    title: tagKeyword ? `${channelLabelMap[ch]}标签 · ${tagKeyword}` : `${channelLabelMap[ch]}排行榜`,
    channel: ch,
    tagKeyword,
    searchKeyword: '',
    searchCat: '',
    searchScopes: [],
    sortOptions: [
      { label: '排名', href: `${pathname}?sort=rank`, active: sort === 'rank' },
      { label: '日期', href: `${pathname}?sort=date`, active: sort === 'date' },
      { label: '标注数', href: `${pathname}?sort=collects`, active: sort === 'collects' },
      { label: '名称', href: `${pathname}?sort=title`, active: sort === 'title' },
    ],
    facets: [
      {
        title: '分类',
        options: ch === 'book'
          ? [
              { label: '全部', href: `/book/browser?sort=${sort}`, active: pathname === '/book/browser' },
              { label: '漫画', href: `/book/browser/comic?sort=${sort}`, active: pathname.includes('/comic') },
              { label: '小说', href: `/book/browser/novel?sort=${sort}`, active: pathname.includes('/novel') },
              { label: '画集', href: `/book/browser/illustration?sort=${sort}`, active: pathname.includes('/illustration') },
            ]
          : [
              { label: '全部', href: `/${ch}/browser?sort=${sort}`, active: !rest },
              { label: 'TV', href: `/${ch}/browser/tv?sort=${sort}`, active: pathname.includes('/tv') },
              { label: '剧场版', href: `/${ch}/browser/movie?sort=${sort}`, active: pathname.includes('/movie') },
              { label: 'WEB', href: `/${ch}/browser/web?sort=${sort}`, active: pathname.includes('/web') },
              { label: 'OVA', href: `/${ch}/browser/ova?sort=${sort}`, active: pathname.includes('/ova') },
            ],
      },
      {
        title: '时间',
        options: [
          { label: '全部', href: `/${ch}/browser?sort=${sort}`, active: !pathname.includes('/airtime/') },
          { label: '2026年', href: `/${ch}/browser/airtime/2026?sort=${sort}`, active: pathname.includes('/2026') },
          { label: '2025年', href: `/${ch}/browser/airtime/2025?sort=${sort}`, active: pathname.includes('/2025') },
          { label: '2024年', href: `/${ch}/browser/airtime/2024?sort=${sort}`, active: pathname.includes('/2024') },
          { label: '2023年', href: `/${ch}/browser/airtime/2023?sort=${sort}`, active: pathname.includes('/2023') },
        ],
      },
      {
        title: '地区',
        options: [
          { label: '全部', href: `/${ch}/browser?sort=${sort}`, active: !pathname.includes('/jp') && !pathname.includes('/en') && !pathname.includes('/cn') },
          { label: '日本', href: `/${ch}/browser/jp?sort=${sort}`, active: pathname.includes('/jp') },
          { label: '欧美', href: `/${ch}/browser/en?sort=${sort}`, active: pathname.includes('/en') },
          { label: '中国', href: `/${ch}/browser/cn?sort=${sort}`, active: pathname.includes('/cn') },
        ],
      },
    ],
    items,
    monoItems: [],
    tagCloud: [],
    pagination: {
      current: pageNum,
      totalText: `${pageNum} / 186`,
      prevHref: pageNum > 1 ? `${pathname}?sort=${sort}&page=${pageNum - 1}` : '',
      nextHref: `${pathname}?sort=${sort}&page=${pageNum + 1}`,
      pages: [1, 2, 3, 4, 5].map(n => ({
        label: String(n),
        href: `${pathname}?sort=${sort}&page=${n}`,
        active: n === pageNum,
      })),
    },
    user: devUser,
  }
}

export function createDevMockUser(fullUrl: string): UserPageData {
  const parsed = new URL(fullUrl, 'https://bgm.tv')
  const pathname = parsed.pathname.replace(/\/+$/, '') || '/user/tsugumi_dev'
  const sp = parsed.searchParams

  const listMatch = pathname.match(/^\/(anime|book|music|game|real)\/list\/([^/?#]+)(?:\/(wish|collect|do|on_hold|dropped))?$/)
  const userMatch = pathname.match(/^\/user\/([^/?#]+)(?:\/(.*))?$/)

  const uid = decodeURIComponent(listMatch?.[2] || userMatch?.[1] || 'tsugumi_dev')
  const isSelf = uid === 'tsugumi_dev'
  const rest = userMatch?.[2] || ''
  const channel = (listMatch?.[1] || 'anime') as Exclude<SubjectCategory, 'all'>
  const listStatus = (listMatch?.[3] || (listMatch ? 'overview' : 'collect')) as CollectionStatusSlug

  let tab: UserTabId = 'overview'
  if (listMatch)
    tab = 'collections'
  else if (rest === 'timeline')
    tab = 'timeline'
  else if (rest === 'mono' || rest.startsWith('mono/'))
    tab = 'mono'
  else if (rest === 'blog' || rest.startsWith('blog/'))
    tab = 'blog'
  else if (rest === 'index' || rest === 'index/collect')
    tab = 'index'
  else if (rest === 'groups')
    tab = 'groups'
  else if (rest === 'friends' || rest === 'rev_friends')
    tab = 'friends'
  else if (rest === 'wiki' || rest.startsWith('wiki/'))
    tab = 'wiki'

  const encUid = encodeURIComponent(uid)
  const devViewer = {
    id: 'tsugumi_dev',
    name: '冴えない彼女',
    avatar: '/covers/frieren.jpg',
    url: '/user/tsugumi_dev',
    gh: 'devmockgh',
    notifyCount: 2,
    isLoggedIn: true,
  }

  const nameMap: Record<string, string> = {
    tsugumi_dev: '冴えない彼女',
    sai: 'Sai',
    xban: 'XBan',
    minex: '冬萤',
  }

  const statsAll: UserStatsSummary = {
    channel: 'all',
    label: '全部',
    total: 842,
    completed: 586,
    completionRate: '69.6%',
    meanScore: '7.86',
    stdDev: '1.08',
    ratedCount: 492,
    buckets: [
      { score: 10, count: 28, percent: 15.2 },
      { score: 9, count: 96, percent: 52.1 },
      { score: 8, count: 184, percent: 100 },
      { score: 7, count: 118, percent: 64.1 },
      { score: 6, count: 46, percent: 25.0 },
      { score: 5, count: 14, percent: 7.6 },
      { score: 4, count: 4, percent: 2.5 },
      { score: 3, count: 2, percent: 2.0 },
      { score: 2, count: 0, percent: 0 },
      { score: 1, count: 0, percent: 0 },
    ],
  }

  const statsAnime: UserStatsSummary = {
    ...statsAll,
    channel: 'anime',
    label: '动画',
    total: 528,
    completed: 392,
    completionRate: '74.2%',
    meanScore: '7.94',
    ratedCount: 348,
  }

  const statsBook: UserStatsSummary = {
    ...statsAll,
    channel: 'book',
    label: '书籍',
    total: 164,
    completed: 102,
    completionRate: '62.2%',
    meanScore: '8.12',
    ratedCount: 89,
  }

  const statsGame: UserStatsSummary = {
    ...statsAll,
    channel: 'game',
    label: '游戏',
    total: 92,
    completed: 58,
    completionRate: '63.0%',
    meanScore: '7.75',
    ratedCount: 42,
  }

  const navTabs: UserPageData['navTabs'] = [
    { id: 'overview', label: '时光机', href: `/user/${encUid}`, active: tab === 'overview' },
    { id: 'collections', label: '收藏', href: `/${channel}/list/${encUid}/collect`, active: tab === 'collections' },
    { id: 'timeline', label: '时间胶囊', href: `/user/${encUid}/timeline`, active: tab === 'timeline' },
    { id: 'mono', label: '人物', href: `/user/${encUid}/mono`, active: tab === 'mono' },
    { id: 'blog', label: '日志', href: `/user/${encUid}/blog`, active: tab === 'blog' },
    { id: 'index', label: '目录', href: `/user/${encUid}/index`, active: tab === 'index' },
    { id: 'groups', label: '小组', href: `/user/${encUid}/groups`, active: tab === 'groups' },
    { id: 'friends', label: '好友', href: `/user/${encUid}/friends`, active: tab === 'friends' },
    { id: 'wiki', label: '维基', href: `/user/${encUid}/wiki`, active: tab === 'wiki' },
    { id: 'doujin', label: '天窗', href: `https://doujin.bgm.tv/user/${encUid}`, active: false, external: true },
  ]

  const verb = getActionVerb(channel)
  let subTabs: UserPageData['subTabs'] = []
  if (tab === 'collections') {
    subTabs = [
      { label: '概览', href: `/${channel}/list/${encUid}`, active: listStatus === 'overview' },
      { label: `在${verb} (9)`, href: `/${channel}/list/${encUid}/do`, active: listStatus === 'do' },
      { label: `${verb}过 (392)`, href: `/${channel}/list/${encUid}/collect`, active: listStatus === 'collect' },
      { label: `想${verb} (86)`, href: `/${channel}/list/${encUid}/wish`, active: listStatus === 'wish' },
      { label: '搁置 (24)', href: `/${channel}/list/${encUid}/on_hold`, active: listStatus === 'on_hold' },
      { label: '抛弃 (17)', href: `/${channel}/list/${encUid}/dropped`, active: listStatus === 'dropped' },
    ]
  }
  else if (tab === 'mono') {
    subTabs = [
      { label: '概览', href: `/user/${encUid}/mono`, active: rest === 'mono' },
      { label: '虚构角色', href: `/user/${encUid}/mono/character`, active: rest === 'mono/character' },
      { label: '现实人物', href: `/user/${encUid}/mono/person`, active: rest === 'mono/person' },
    ]
  }
  else if (tab === 'index') {
    subTabs = [
      { label: '创建的目录', href: `/user/${encUid}/index`, active: rest === 'index' },
      { label: '收藏的目录', href: `/user/${encUid}/index/collect`, active: rest === 'index/collect' },
    ]
  }
  else if (tab === 'friends') {
    subTabs = [
      { label: isSelf ? '我关注的好友' : 'TA 关注的好友', href: `/user/${encUid}/friends`, active: rest === 'friends' },
      { label: isSelf ? '关注我的人' : '关注 TA 的人', href: `/user/${encUid}/rev_friends`, active: rest === 'rev_friends' },
    ]
  }
  else if (tab === 'wiki') {
    subTabs = [
      { label: '编辑的条目 (126)', href: `/user/${encUid}/wiki`, active: rest === 'wiki' },
      { label: '章节', href: `/user/${encUid}/wiki/ep`, active: rest === 'wiki/ep' },
      { label: '角色', href: `/user/${encUid}/wiki/character`, active: rest === 'wiki/character' },
      { label: '人物', href: `/user/${encUid}/wiki/person`, active: rest === 'wiki/person' },
      { label: '条目关联', href: `/user/${encUid}/wiki/subject_relation`, active: rest === 'wiki/subject_relation' },
    ]
  }

  const sampleShowcases = [
    { id: '400602', title: '葬送的芙莉莲', subtitle: '葬送のフリーレン', cover: '/covers/frieren.jpg' },
    { id: '414467', title: '迷宫饭', subtitle: 'ダンジョン飯', cover: '/covers/meshi.jpg' },
    { id: '467461', title: '胆大党', subtitle: 'ダンダダン', cover: '/covers/dandadan.jpg' },
    { id: '424663', title: '药屋少女的呢喃', subtitle: '薬屋のひとりごと', cover: '/covers/kusuriya.jpg' },
    { id: '485936', title: '孤独摇滚！', subtitle: 'ぼっち・ざ・ろっく！', cover: '/covers/bocchi.jpg' },
    { id: '305429', title: '败犬女主太多了！', subtitle: '負けヒロインが多すぎる！', cover: '/covers/makeine.jpg' },
  ]

  const mockBlogs = [
    {
      id: '382180',
      title: '重看芙莉莲：在勇者死后的世界里，我们如何丈量漫长的告别',
      url: '/blog/382180',
      cover: '/covers/frieren.jpg',
      excerpt: '距离第一集两小时特别篇播出已经过去许久，本作最独特的地方在于它把传统奇幻的终点当成起点，用近乎散文诗的笔触拆解记忆的重量…',
      time: '2026-10-25 21:40',
      replies: '18 回复',
      tags: [
        { name: '动画考据', href: `/user/${encUid}/blog/tag/动画考据` },
        { name: '演出笔记', href: `/user/${encUid}/blog/tag/演出笔记` },
      ],
    },
    {
      id: '379410',
      title: '九井谅子的地下城生态学：为什么《迷宫饭》的世界观如此严丝合缝',
      url: '/blog/379410',
      cover: '/covers/meshi.jpg',
      excerpt: '从走路菇的菌丝共生到宝箱怪的寄居蟹结构，迷宫饭并非单纯套着美食皮的奇幻冒险，而是一部扎实到可怕的异世界博物志…',
      time: '2026-08-12 16:15',
      replies: '32 回复',
      tags: [
        { name: '漫画书评', href: `/user/${encUid}/blog/tag/漫画书评` },
      ],
    },
  ]

  const mockMonoChars = [
    { id: '86246', kind: 'character' as const, name: '芙莉莲', subtitle: '葬送的芙莉莲', avatar: '/covers/frieren.jpg', url: '/character/86246' },
    { id: '86247', kind: 'character' as const, name: '玛露希尔', subtitle: '迷宫饭', avatar: '/covers/meshi.jpg', url: '/character/86247' },
    { id: '86248', kind: 'character' as const, name: '后藤一里', subtitle: '孤独摇滚！', avatar: '/covers/bocchi.jpg', url: '/character/86248' },
    { id: '86249', kind: 'character' as const, name: '猫猫', subtitle: '药屋少女的呢喃', avatar: '/covers/kusuriya.jpg', url: '/character/86249' },
  ]

  const mockMonoPersons = [
    { id: '31113', kind: 'person' as const, name: '斎藤圭一郎', subtitle: '监督 / 演出 / 原画', avatar: '/covers/dandadan.jpg', url: '/person/31113' },
    { id: '7575', kind: 'person' as const, name: '種﨑敦美', subtitle: '声优', avatar: '/covers/makeine.jpg', url: '/person/7575' },
  ]

  const mockFriends = [
    { id: 'sai', name: 'Sai', avatar: '/covers/dandadan.jpg', url: '/user/sai' },
    { id: 'xban', name: 'XBan', avatar: '/covers/meshi.jpg', url: '/user/xban' },
    { id: 'minex', name: '冬萤', avatar: '/covers/kusuriya.jpg', url: '/user/minex' },
    { id: 'kuro', name: '空山君', avatar: '/covers/bocchi.jpg', url: '/user/kuro' },
    { id: 'haru', name: 'Haruka', avatar: '/covers/makeine.jpg', url: '/user/haru' },
  ]

  const mockGroups = [
    { id: 'boring', name: '靠谱人生茶话会', icon: '/covers/frieren.jpg', members: '28410 位成员', url: '/group/boring' },
    { id: 'dev', name: '番组开发', icon: '/covers/meshi.jpg', members: '1788 位成员', url: '/group/dev' },
    { id: 'sakuga', name: '作画研究', icon: '/covers/dandadan.jpg', members: '6520 位成员', url: '/group/sakuga' },
    { id: 'bmoji', name: 'bmoji分享与研究', icon: '/covers/bocchi.jpg', members: '92 位成员', url: '/group/bmoji' },
  ]

  const activeTag = sp.get('tag') || ''
  const activeOrder = sp.get('orderby') || ''
  const rawColItems = [
    {
      id: '400602',
      title: '葬送的芙莉莲',
      subtitle: '葬送のフリーレン',
      cover: '/covers/frieren.jpg',
      info: '28话 / 2023年9月29日 / 斎藤圭一郎 / 山田鐘人・アベツカサ / MADHOUSE',
      infoParts: ['28话', '2023年9月29日', '斎藤圭一郎', 'MADHOUSE'],
      myStars: 9,
      collectedAt: '2026-10-28',
      tags: ['公路片', '奇幻', 'MADHOUSE', '2023年10月'],
      comment: '情绪克制但后劲绵长，Evan Call 的配乐把时间流逝的颗粒感衬托到了极致。',
      canEdit: isSelf,
    },
    {
      id: '414467',
      title: '迷宫饭',
      subtitle: 'ダンジョン飯',
      cover: '/covers/meshi.jpg',
      info: '24话 / 2024年1月4日 / 宮島善博 / 九井諒子 / TRIGGER',
      infoParts: ['24话', '2024年1月4日', '宮島善博', 'TRIGGER'],
      myStars: 9,
      collectedAt: '2026-09-16',
      tags: ['奇幻', '美食', 'TRIGGER', '漫改'],
      comment: '地下城生态闭环无懈可击，中期转折张力拉满。',
      canEdit: isSelf,
    },
    {
      id: '485936',
      title: '孤独摇滚！',
      subtitle: 'ぼっち・ざ・ろっく！',
      cover: '/covers/bocchi.jpg',
      info: '12话 / 2022年10月8日 / 斎藤圭一郎 / CloverWorks',
      infoParts: ['12话', '2022年10月8日', '斎藤圭一郎', 'CloverWorks'],
      myStars: 10,
      collectedAt: '2026-06-04',
      tags: ['音乐', '青春', 'CloverWorks', '漫改'],
      comment: '第八话 Live 分镜演出堪称十年一遇的神回。',
      canEdit: isSelf,
    },
    {
      id: '467461',
      title: '胆大党',
      subtitle: 'ダンダダン',
      cover: '/covers/dandadan.jpg',
      info: '12话 / 2024年10月3日 / 山代風我 / Science SARU',
      infoParts: ['12话', '2024年10月3日', '山代風我', 'Science SARU'],
      myStars: 8,
      collectedAt: '2026-11-02',
      tags: ['动作', 'ScienceSARU', '漫改'],
      comment: '第 7 话背动与钢琴声画对位令人拍案叫绝。',
      canEdit: isSelf,
    },
  ]

  const filteredByTag = activeTag
    ? rawColItems.filter(i => i.tags.includes(activeTag))
    : rawColItems

  const tmlType = sp.get('type') || 'all'

  return {
    tab,
    url: `${pathname}${parsed.search}`,
    owner: {
      id: uid,
      name: nameMap[uid] || uid,
      avatar: isSelf ? '/covers/frieren.jpg' : '/covers/dandadan.jpg',
      joinDate: isSelf ? '2019-04-12' : '2008-06-19',
      bio: isSelf
        ? '偏爱公路片、日常演出与长线群像考据。\n慢慢点格子，记录每一部打动过自己的作品。'
        : '黄色い百合よなぜ別れ際に咲っている\n万代不易を欲するのは無為と云うの?',
      bioHtml: isSelf
        ? '偏爱公路片、日常演出与长线群像考据。<br>慢慢点格子，记录每一部打动过自己的作品。'
        : '黄色い百合よなぜ別れ際に咲っている<br>万代不易を欲するのは無為と云うの?',
      networkServices: [
        { service: 'Steam', color: '#171A21', value: isSelf ? 'tsugumi_wk' : 'Saic', href: 'https://steamcommunity.com' },
        { service: 'PSN', color: '#004AB0', value: isSelf ? 'Tsugumi_JP' : 'Saiccc', href: '' },
        { service: 'NS', color: '#E30B20', value: 'SW-8449-7304-3894', href: '' },
        { service: 'GitHub', color: '#333333', value: isSelf ? 'tsugumi-ui' : 'Sai', href: 'https://github.com' },
      ],
      isSelf,
      isFriend: !isSelf && uid === 'xban',
      syncPercent: isSelf ? null : 76.4,
      syncCommonCount: isSelf ? null : 42,
      connectHref: isSelf ? '' : `/connect/${encUid}?gh=devmockgh`,
      disconnectHref: isSelf ? '' : `/disconnect/${encUid}?gh=devmockgh`,
      pmHref: isSelf ? '' : `/pm/compose/${encUid}.chii`,
    },
    navTabs,
    subTabs,
    statsByChannel: {
      all: statsAll,
      anime: statsAnime,
      book: statsBook,
      game: statsGame,
    },
    overview: {
      categories: [
        {
          channel: 'anime',
          label: '动画',
          href: `/anime/list/${encUid}/collect`,
          counts: [
            { status: 'do', label: '在看', count: 9, href: `/anime/list/${encUid}/do` },
            { status: 'collect', label: '看过', count: 392, href: `/anime/list/${encUid}/collect` },
            { status: 'wish', label: '想看', count: 86, href: `/anime/list/${encUid}/wish` },
            { status: 'on_hold', label: '搁置', count: 24, href: `/anime/list/${encUid}/on_hold` },
            { status: 'dropped', label: '抛弃', count: 17, href: `/anime/list/${encUid}/dropped` },
          ],
          groups: [
            { label: '在看', items: sampleShowcases.slice(0, 5) },
            { label: '看过', items: [...sampleShowcases].reverse().slice(0, 5) },
          ],
        },
        {
          channel: 'book',
          label: '书籍',
          href: `/book/list/${encUid}/collect`,
          counts: [
            { status: 'do', label: '在读', count: 4, href: `/book/list/${encUid}/do` },
            { status: 'collect', label: '读过', count: 102, href: `/book/list/${encUid}/collect` },
            { status: 'wish', label: '想读', count: 48, href: `/book/list/${encUid}/wish` },
          ],
          groups: [
            { label: '在读', items: sampleShowcases.slice(2, 6) },
          ],
        },
        {
          channel: 'music',
          label: '音乐',
          href: `/music/list/${encUid}/collect`,
          counts: [
            { status: 'collect', label: '听过', count: 58, href: `/music/list/${encUid}/collect` },
            { status: 'wish', label: '想听', count: 12, href: `/music/list/${encUid}/wish` },
          ],
          groups: [
            {
              label: '听过',
              items: [
                { id: '456693', title: 'Frieren Original Soundtrack', subtitle: '', cover: '' },
                { id: '485936', title: '結束バンド', subtitle: '', cover: '' },
                { id: '400602', title: '晴る - ヨルシカ', subtitle: '', cover: '' },
              ],
            },
          ],
        },
      ],
      capsule: [
        { id: 'cp1', action: '看过', targetText: 'ep.18 一级魔法使选拔测验', targetUrl: '/subject/400602', plainText: '', time: '18 分钟前' },
        { id: 'cp2', action: '在看', targetText: '迷宫饭', targetUrl: '/subject/414467', plainText: '', time: '3 小时前' },
        { id: 'cp3', action: '说', targetText: '', targetUrl: '', plainText: '周末准备把斋藤圭一郎早年的单集演出顺着刷一遍。', time: '昨天 22:15' },
        { id: 'cp4', action: '读过', targetText: '败犬女主太多了！', targetUrl: '/subject/305429', plainText: '', time: '3 天前' },
      ],
      blogs: mockBlogs,
      indices: [
        { id: '105856', title: '演出与分镜值得反复拉片的神回整理', url: '/index/105856', desc: '', createdAt: '2026-06-12', updatedAt: '2026-11-10', stats: [] },
        { id: '87787', title: '我的 2025 年度十佳动画与漫画辑录', url: '/index/87787', desc: '', createdAt: '2026-01-04', updatedAt: '2026-01-04', stats: [] },
      ],
      mono: [...mockMonoChars, ...mockMonoPersons],
      friends: mockFriends,
      groups: mockGroups,
      totalGroupsCount: 24,
    },
    collection: {
      channel,
      status: listStatus,
      activeTag,
      sortOptions: [
        { label: '收藏时间', href: `/${channel}/list/${encUid}/${listStatus}`, active: activeOrder === '' },
        { label: '评价', href: `/${channel}/list/${encUid}/${listStatus}?orderby=rate`, active: activeOrder === 'rate' },
        { label: '发售日', href: `/${channel}/list/${encUid}/${listStatus}?orderby=date`, active: activeOrder === 'date' },
        { label: '名称', href: `/${channel}/list/${encUid}/${listStatus}?orderby=title`, active: activeOrder === 'title' },
      ],
      items: filteredByTag,
      overviewGroups: [
        { label: `在${verb}`, count: 9, href: `/${channel}/list/${encUid}/do`, items: sampleShowcases.slice(0, 6) },
        { label: `${verb}过`, count: 392, href: `/${channel}/list/${encUid}/collect`, items: [...sampleShowcases].reverse() },
        { label: `想${verb}`, count: 86, href: `/${channel}/list/${encUid}/wish`, items: sampleShowcases.slice(1, 5) },
      ],
      tags: [
        { name: '漫改', count: 148, href: `/${channel}/list/${encUid}/${listStatus}?tag=漫改`, active: activeTag === '漫改' },
        { name: '奇幻', count: 86, href: `/${channel}/list/${encUid}/${listStatus}?tag=奇幻`, active: activeTag === '奇幻' },
        { name: '公路片', count: 34, href: `/${channel}/list/${encUid}/${listStatus}?tag=公路片`, active: activeTag === '公路片' },
        { name: 'MADHOUSE', count: 42, href: `/${channel}/list/${encUid}/${listStatus}?tag=MADHOUSE`, active: activeTag === 'MADHOUSE' },
        { name: 'TRIGGER', count: 29, href: `/${channel}/list/${encUid}/${listStatus}?tag=TRIGGER`, active: activeTag === 'TRIGGER' },
        { name: 'CloverWorks', count: 31, href: `/${channel}/list/${encUid}/${listStatus}?tag=CloverWorks`, active: activeTag === 'CloverWorks' },
      ],
    },
    timeline: {
      activeFilter: tmlType,
      filterOptions: [
        { label: '动态', href: `/user/${encUid}/timeline`, active: tmlType === 'all' },
        { label: '吐槽', href: `/user/${encUid}/timeline?type=say`, active: tmlType === 'say' },
        { label: '收藏', href: `/user/${encUid}/timeline?type=subject`, active: tmlType === 'subject' },
        { label: '进度', href: `/user/${encUid}/timeline?type=progress`, active: tmlType === 'progress' },
        { label: '日志', href: `/user/${encUid}/timeline?type=blog`, active: tmlType === 'blog' },
        { label: '人物', href: `/user/${encUid}/timeline?type=mono`, active: tmlType === 'mono' },
        { label: '目录', href: `/user/${encUid}/timeline?type=index`, active: tmlType === 'index' },
      ],
      canPostSay: isSelf,
      sayFormhash: 'devmockgh',
      items: createDevMockMyTimeline(),
    },
    mono: {
      subKind: rest === 'mono/character' ? 'character' : rest === 'mono/person' ? 'person' : 'overview',
      characters: mockMonoChars,
      persons: mockMonoPersons,
      items: rest === 'mono/person' ? mockMonoPersons : mockMonoChars,
    },
    blog: {
      activeTag: rest.startsWith('blog/tag/') ? decodeURIComponent(rest.slice('blog/tag/'.length)) : '',
      items: mockBlogs,
      tags: [
        { name: '动画考据', href: `/user/${encUid}/blog/tag/动画考据`, active: rest.endsWith('动画考据') },
        { name: '演出笔记', href: `/user/${encUid}/blog/tag/演出笔记`, active: rest.endsWith('演出笔记') },
        { name: '漫画书评', href: `/user/${encUid}/blog/tag/漫画书评`, active: rest.endsWith('漫画书评') },
      ],
    },
    index: {
      subKind: rest === 'index/collect' ? 'collected' : 'created',
      items: [
        {
          id: '105856',
          title: '演出与分镜值得反复拉片的神回整理',
          url: '/index/105856',
          desc: '收录近年 TV 动画中分镜调度、作画张力与配乐叙事高度合一的代表性单集。',
          createdAt: '2026-06-12 19:20',
          updatedAt: '2026-11-10 23:05',
          stats: [{ label: '动画', count: 18 }, { label: '章节', count: 42 }],
        },
        {
          id: '87787',
          title: '我的 2025 年度十佳动画与漫画辑录',
          url: '/index/87787',
          desc: '按个人打分与重看意愿整理的年度私人榜单。',
          createdAt: '2026-01-04 19:49',
          updatedAt: '2026-01-04 19:49',
          stats: [{ label: '动画', count: 10 }, { label: '书籍', count: 6 }, { label: '游戏', count: 3 }],
        },
      ],
    },
    groups: {
      items: mockGroups,
    },
    friends: {
      subKind: rest === 'rev_friends' ? 'rev_friends' : 'friends',
      items: rest === 'rev_friends' ? [...mockFriends].reverse() : mockFriends,
    },
    wiki: {
      subKind: rest === 'wiki' ? 'subject' : rest.slice('wiki/'.length),
      items: [
        { id: 'w1', targetTitle: '葬送的芙莉莲', targetUrl: '/subject/400602', comment: '补充第 18 话分镜与原画关联', isAlarm: false, time: '2026-11-15 20:12' },
        { id: 'w2', targetTitle: '迷宫饭', targetUrl: '/subject/414467', comment: '修正放送日期与单行本卷数', isAlarm: false, time: '2026-10-03 14:28' },
        { id: 'w3', targetTitle: '败犬女主太多了！', targetUrl: '/subject/305429', comment: '新条目', isAlarm: false, time: '2026-07-19 09:45' },
      ],
    },
    pagination: tab === 'collections' && listStatus !== 'overview'
      ? {
          current: 1,
          totalText: '1 / 16',
          prevHref: '',
          nextHref: `/${channel}/list/${encUid}/${listStatus}?page=2`,
          pages: [
            { label: '1', href: `/${channel}/list/${encUid}/${listStatus}?page=1`, active: true },
            { label: '2', href: `/${channel}/list/${encUid}/${listStatus}?page=2`, active: false },
            { label: '3', href: `/${channel}/list/${encUid}/${listStatus}?page=3`, active: false },
          ],
        }
      : { current: 1, totalText: '', prevHref: '', nextHref: '', pages: [] },
    user: devViewer,
  }
}

function buildMockFloors(opId = 'sai'): TopicCommentFloor[] {
  const smile38 = normalizeBgmAssetUrl('/img/smiles/tv/15.gif')
  const smile24 = normalizeBgmAssetUrl('/img/smiles/tv/01.gif')
  return [
    {
      id: '3771630',
      floor: '#2',
      numericFloor: 2,
      time: '2026-11-26 21:45',
      user: {
        id: 'u1',
        name: 'lipu_314',
        avatar: '/covers/c39.jpg',
        url: '/user/u1',
        sign: '作画与演出拉片爱好者',
      },
      isOp: opId === 'u1',
      contentHtml: `前半段穿大衣和买点心的生活流演技太舒服了，后半段结界破碎瞬间的背动分镜直接起鸡皮疙瘩 <img src="${smile38}" class="tsu-bgm-smile" alt="(bgm38)"> 而且这段其实暗藏了后文 <span class="tsu-text-mask">赛丽艾直觉看穿芙莉莲魔力限制</span> 的伏笔！`,
      plainText: '前半段穿大衣和买点心的生活流演技太舒服了，后半段结界破碎瞬间的背动分镜直接起鸡皮疙瘩',
      likes: [
        { value: '80', emoji: '41', total: 46, usersText: '云栗、冬萤、空山君 等 46 人', selected: true, href: '' },
        { value: '140', emoji: '101', total: 19, usersText: 'neo、Haruka 等 19 人', selected: false, href: '' },
      ],
      likeTotal: 65,
      likeTarget: { type: '11', mainId: '1227018', relatedId: '3771630' },
      replyMeta: {
        type: 'ep',
        topicId: '1227018',
        postId: '3771630',
        subReplyId: '0',
        subReplyUid: '10001',
        postUid: '20001',
        subPostType: 0,
        authorName: 'lipu_314',
        plainQuote: '前半段穿大衣和买点心的生活流演技太舒服了',
      },
      subReplies: [
        {
          id: '3771631',
          floor: '#2-1',
          time: '2026-11-26 21:49',
          user: { id: '2', name: '云栗', avatar: '/covers/c25.jpg', url: '/user/2', sign: '' },
          isOp: opId === '2',
          contentHtml: `那卡水面倒影切天空的全景镜头配 Evan Call 的铜管简直神来之笔 <img src="${smile24}" class="tsu-bgm-smile" alt="(bgm24)">`,
          plainText: '那卡水面倒影切天空的全景镜头配 Evan Call 的铜管简直神来之笔',
          likes: [{ value: '80', emoji: '41', total: 8, usersText: 'lipu_314 等 8 人', selected: false, href: '' }],
          replyMeta: {
            type: 'ep',
            topicId: '1227018',
            postId: '3771630',
            subReplyId: '3771631',
            subReplyUid: '20002',
            postUid: '20001',
            subPostType: 1,
            authorName: '云栗',
            plainQuote: '那卡水面倒影切天空的全景镜头配 Evan Call 的铜管简直神来之笔',
          },
        },
        {
          id: '3771632',
          floor: '#2-2',
          time: '2026-11-26 21:54',
          user: { id: opId, name: opId === 'sai' ? 'Sai' : '冬萤', avatar: '/covers/c22.jpg', url: `/user/${opId}`, sign: '' },
          isOp: true,
          contentHtml: '对比漫画第 37 话，动画把原本两格的蓄力过程扩充成了完整的空间纵深调度。',
          plainText: '对比漫画第 37 话，动画把原本两格的蓄力过程扩充成了完整的空间纵深调度。',
          likes: [],
          replyMeta: null,
        },
        {
          id: '3771633',
          floor: '#2-3',
          time: '2026-11-26 22:02',
          user: { id: 'kuro', name: '空山君', avatar: '/covers/c23.jpg', url: '/user/kuro', sign: '' },
          isOp: false,
          contentHtml: '同意！特别是雨停之后光线一点点漫过考场树冠的色指变化太讲究了。',
          plainText: '同意！特别是雨停之后光线一点点漫过考场树冠的色指变化太讲究了。',
          likes: [],
          replyMeta: null,
        },
        {
          id: '3771634',
          floor: '#2-4',
          time: '2026-11-26 22:10',
          user: { id: 'haru', name: 'Haruka', avatar: '/covers/c41.jpg', url: '/user/haru', sign: '' },
          isOp: false,
          contentHtml: '已经在循环拉片第三遍了，摄影监督伏原茜这季状态拉满。',
          plainText: '已经在循环拉片第三遍了，摄影监督伏原茜这季状态拉满。',
          likes: [],
          replyMeta: null,
        },
        {
          id: '3771635',
          floor: '#2-5',
          time: '2026-11-26 22:18',
          user: { id: 'neo', name: 'neo', avatar: '/covers/c42.jpg', url: '/user/neo', sign: '' },
          isOp: false,
          contentHtml: '陨铁鸟被抓住瞬间的音效也有做低频抽离处理，戴耳机听非常明显。',
          plainText: '陨铁鸟被抓住瞬间的音效也有做低频抽离处理，戴耳机听非常明显。',
          likes: [],
          replyMeta: null,
        },
        {
          id: '3771636',
          floor: '#2-6',
          time: '2026-11-26 22:25',
          user: { id: 'u2', name: 'minex', avatar: '/covers/c40.jpg', url: '/user/u2', sign: '' },
          isOp: false,
          contentHtml: '半年番能保持这种单集完成度真是奢侈。',
          plainText: '半年番能保持这种单集完成度真是奢侈。',
          likes: [],
          replyMeta: null,
        },
      ],
    },
    {
      id: '3771640',
      floor: '#3',
      numericFloor: 3,
      time: '2026-11-26 22:12',
      user: {
        id: 'u2',
        name: 'minex',
        avatar: '/covers/c40.jpg',
        url: '/user/u2',
        sign: '静水流深',
      },
      isOp: false,
      contentHtml: '<div class="quote"><q>真正重要的魔法往往藏在最不起眼的日常里。</q></div>康涅和拉比涅这对欢喜冤家的拌嘴把严肃测验调剂得恰到好处，群像立得非常快。',
      plainText: '康涅和拉比涅这对欢喜冤家的拌嘴把严肃测验调剂得恰到好处，群像立得非常快。',
      likes: [
        { value: '79', emoji: '40', total: 21, usersText: 'Haruka 等 21 人', selected: false, href: '' },
      ],
      likeTotal: 21,
      replyMeta: {
        type: 'ep',
        topicId: '1227018',
        postId: '3771640',
        subReplyId: '0',
        subReplyUid: '10001',
        postUid: '20003',
        subPostType: 0,
        authorName: 'minex',
        plainQuote: '康涅和拉比涅这对欢喜冤家的拌嘴把严肃测验调剂得恰到好处',
      },
      subReplies: [],
    },
    {
      id: '3771652',
      floor: '#4',
      numericFloor: 4,
      time: '2026-11-27 00:08',
      user: {
        id: opId,
        name: opId === 'sai' ? 'Sai' : '冬萤',
        avatar: '/covers/c22.jpg',
        url: `/user/${opId}`,
        sign: '缓慢补番中',
      },
      isOp: true,
      contentHtml: '补充一张考场分队方位示意图整理，可以对照下一集各小队的遭遇战路线来看。',
      plainText: '补充一张考场分队方位示意图整理，可以对照下一集各小队的遭遇战路线来看。',
      likes: [
        { value: '80', emoji: '41', total: 14, usersText: '云栗 等 14 人', selected: false, href: '' },
      ],
      likeTotal: 14,
      replyMeta: null,
      subReplies: [],
    },
  ]
}

export function createDevMockMono(url = '/character/86246'): MonoPageData {
  const clean = url.split(/[?#]/)[0].replace(/\/+$/, '')
  const isCrt = clean.startsWith('/character/')
  const idMatch = clean.match(/^\/(?:character|person)\/(\d+)/)
  const id = idMatch ? idMatch[1] : '86246'
  const kind: MonoKind = isCrt ? 'character' : 'person'

  let tab: MonoTabId = 'overview'
  if (clean.includes('/works/voice'))
    tab = 'voice'
  else if (clean.includes('/works'))
    tab = 'works'
  else if (clean.includes('/collabs'))
    tab = 'collabs'
  else if (clean.includes('/album'))
    tab = 'album'
  else if (clean.includes('/collections'))
    tab = 'collections'

  const devViewer = {
    id: 'tsugumi_dev',
    name: '冴えない彼女',
    avatar: '/covers/c02.jpg',
    url: '/user/tsugumi_dev',
    isLoggedIn: true,
    gh: 'devmockgh',
    notifyCount: 2,
  }

  if (kind === 'character') {
    const crtPresets: Record<string, { name: string, cn: string, img: string, cv: string, cvId: string }> = {
      '86246': { name: 'フリーレン', cn: '芙莉莲', img: '/covers/c30.jpg', cv: '種﨑敦美', cvId: '7575' },
      '86247': { name: 'フェルン', cn: '菲伦', img: '/covers/c31.jpg', cv: '市ノ瀬加那', cvId: '31131' },
      '86248': { name: 'シュタルク', cn: '休塔尔克', img: '/covers/c32.jpg', cv: '小林千晃', cvId: '33503' },
      '86249': { name: 'ヒンメル', cn: '辛美尔', img: '/covers/c33.jpg', cv: '岡本信彦', cvId: '4950' },
    }
    const meta = crtPresets[id] || crtPresets['86246']
    return {
      kind: 'character',
      id,
      tab,
      url,
      name: meta.name,
      nameCn: meta.cn,
      portrait: meta.img,
      jobs: ['虚拟角色'],
      summary: '曾与勇者辛美尔、僧侣海塔、矮人战士艾泽一同历经十年冒险击败魔王的精灵族魔法使。\n拥有漫长寿命的她对时间流逝原本近乎钝感，直到辛美尔逝世时落泪，才决心重新踏上“知晓人心”与收集民间奇妙魔法的北方旅途。嗜睡、喜欢翻箱倒柜寻找魔导书，总被宝箱怪咬住不放。',
      infobox: [
        { label: '简体中文名', value: meta.cn },
        { label: '别名', value: 'Frieren / 葬送的芙莉莲' },
        { label: '性别', value: '女' },
        { label: '种族', value: '精灵' },
        { label: '职业', value: '魔法使（一级魔法使测验挑战者）' },
        { label: '喜好', value: '收集民间魔法、甜食、赖床' },
      ],
      isCollected: true,
      collectActionUrl: `/character/${id}/erase_collect?gh=devmockgh`,
      totalCollectors: 4826,
      navTabs: [
        { id: 'overview', label: '概览', href: `/character/${id}`, active: tab === 'overview' },
        { id: 'album', label: '相册', href: `/character/${id}/album`, active: tab === 'album' },
        { id: 'collections', label: '收藏用户', href: `/character/${id}/collections`, active: tab === 'collections' },
      ],
      facets: [],
      sortOptions: [],
      works: [
        {
          subjectId: '400602',
          title: '葬送的芙莉莲',
          subtitle: '葬送のフリーレン',
          cover: '/covers/frieren.jpg',
          category: 'anime',
          roles: ['主角'],
          info: '2023年9月29日 · 28话 · MADHOUSE',
          score: 8.5,
          votes: 36998,
          rank: 43,
          collectedStatus: '在看',
          actors: [{ id: meta.cvId, name: meta.cv, avatar: '/covers/c24.jpg', url: `/person/${meta.cvId}`, tag: 'CV' }],
          spoiler: false,
        },
        {
          subjectId: '515759',
          title: '葬送的芙莉莲 第二季',
          subtitle: '葬送のフリーレン 第2期',
          cover: '/covers/c36.jpg',
          category: 'anime',
          roles: ['主角'],
          info: 'TV 续作 · MADHOUSE',
          score: null,
          votes: 0,
          rank: null,
          collectedStatus: '想看',
          actors: [{ id: meta.cvId, name: meta.cv, avatar: '/covers/c24.jpg', url: `/person/${meta.cvId}`, tag: 'CV' }],
          spoiler: false,
        },
        {
          subjectId: '305429',
          title: '葬送的芙莉莲 原作漫画',
          subtitle: '葬送のフリーレン',
          cover: '/covers/c18.jpg',
          category: 'book',
          roles: ['主角'],
          info: '山田鐘人・アベツカサ / 小学館',
          score: 8.4,
          votes: 9210,
          rank: 88,
          collectedStatus: '读过',
          actors: [],
          spoiler: false,
        },
        {
          subjectId: '459283',
          title: '迷你动画 ～●●的魔法～',
          subtitle: '葬送のフリーレン ～●●の魔法～',
          cover: '/covers/c37.jpg',
          category: 'anime',
          roles: ['主角'],
          info: 'WEB 短篇动画',
          score: 7.3,
          votes: 2410,
          rank: null,
          collectedStatus: '',
          actors: [{ id: meta.cvId, name: meta.cv, avatar: '/covers/c24.jpg', url: `/person/${meta.cvId}`, tag: 'CV' }],
          spoiler: false,
        },
      ],
      voicePairs: [],
      relations: [
        { id: '86247', kind: 'character', relation: '弟子 / 旅伴', name: '菲伦', avatar: '/covers/c31.jpg', url: '/character/86247', countNote: '', spoiler: false },
        { id: '86249', kind: 'character', relation: '勇者小队同伴', name: '辛美尔', avatar: '/covers/c33.jpg', url: '/character/86249', countNote: '', spoiler: false },
        { id: '86248', kind: 'character', relation: '前卫同伴', name: '休塔尔克', avatar: '/covers/c32.jpg', url: '/character/86248', countNote: '', spoiler: false },
        { id: '129041', kind: 'character', relation: '师祖', name: '赛丽艾', avatar: '/covers/c24.jpg', url: '/character/129041', countNote: '', spoiler: true },
      ],
      collabs: [],
      photos: [
        { id: 'p1', src: '/covers/c30.jpg', href: '/covers/c30.jpg', caption: 'TV 动画第 1 期主视觉角色立绘' },
        { id: 'p2', src: '/covers/frieren.jpg', href: '/covers/frieren.jpg', caption: '北方旅途冬季衣装设定' },
        { id: 'p3', src: '/covers/c36.jpg', href: '/covers/c36.jpg', caption: '一级魔法使选拔篇宣传图' },
      ],
      collectors: [
        { id: 'u1', name: 'lipu_314', avatar: '/covers/c39.jpg', url: '/user/u1', time: '18 分钟前' },
        { id: '2', name: '云栗', avatar: '/covers/c25.jpg', url: '/user/2', time: '2 小时前' },
        { id: 'haru', name: 'Haruka', avatar: '/covers/c41.jpg', url: '/user/haru', time: '昨天' },
      ],
      recentCollectors: [
        { id: 'u1', name: 'lipu_314', avatar: '/covers/c39.jpg', url: '/user/u1', time: '18 分钟前' },
        { id: '2', name: '云栗', avatar: '/covers/c25.jpg', url: '/user/2', time: '2 小时前' },
      ],
      recommendedIndices: [
        { id: '55040', title: '令和年代最令人难忘的女性主角选集', url: '/index/55040', authorName: '冬萤', authorUrl: '/user/863286', avatar: '/covers/c22.jpg' },
      ],
      floors: buildMockFloors('u1'),
      replyForm: {
        canReply: true,
        action: `/character/${id}/new_reply`,
        formhash: 'devmockgh',
        lastview: '1795833128',
      },
      pagination: { current: 1, totalText: '', prevHref: '', nextHref: '', pages: [] },
      user: devViewer,
    }
  }

  // 现实人物 (`/person/:id`)
  const isSeiyuu = id === '7575' || id === '31131' || id === '33503' || tab === 'voice'
  const prsnName = isSeiyuu ? '種﨑敦美' : '斎藤圭一郎'
  const prsnCn = isSeiyuu ? '种崎敦美' : '斋藤圭一郎'
  return {
    kind: 'person',
    id,
    tab,
    url,
    name: prsnName,
    nameCn: prsnCn,
    portrait: isSeiyuu ? '/covers/c24.jpg' : '/covers/c21.jpg',
    jobs: isSeiyuu ? ['声优', '演员'] : ['导演', '分镜', '演出', '原画'],
    summary: isSeiyuu
      ? '日本女性配音员，大分县出身，所属东京俳优生活协同组合。声线跨度极广，从沉静内敛的千年精灵芙莉莲、天真烂漫的阿尼亚到细腻写实的青春期少女均能游刃有余地演绎，曾包揽第 17 届声优奖主演声优奖与助演声优奖。'
      : '日本新锐动画演出家、监督、原画师。擅长以克制的自然光影、富有呼吸感的生活演技与极具爆发力的空间背动镜头构筑作品基调，代表监督作品包括《孤独摇滚！》与《葬送的芙莉莲》。',
    infobox: isSeiyuu
      ? [
          { label: '简体中文名', value: '种崎敦美' },
          { label: '纯假名', value: 'たねざき あつみ' },
          { label: '性别', value: '女' },
          { label: '生日', value: '9月27日' },
          { label: '出身地', value: '日本·大分县' },
          { label: '事务所', value: '東京俳優生活協同組合' },
        ]
      : [
          { label: '简体中文名', value: '斋藤圭一郎' },
          { label: '纯假名', value: 'さいとう けいいちろう' },
          { label: '性别', value: '男' },
          { label: '生日', value: '1993年1月18日' },
          { label: '毕业院校', value: '京都精华大学动画科' },
        ],
    isCollected: false,
    collectActionUrl: `/person/${id}/collect?gh=devmockgh`,
    totalCollectors: isSeiyuu ? 6940 : 3412,
    navTabs: [
      { id: 'overview', label: '概览', href: `/person/${id}`, active: tab === 'overview' },
      { id: 'works', label: '参与作品', href: `/person/${id}/works`, active: tab === 'works' },
      ...(isSeiyuu ? [{ id: 'voice' as const, label: '配音角色', href: `/person/${id}/works/voice`, active: tab === 'voice' }] : []),
      { id: 'collabs', label: '合作搭档', href: `/person/${id}/collabs`, active: tab === 'collabs' },
      { id: 'album', label: '相册', href: `/person/${id}/album`, active: tab === 'album' },
      { id: 'collections', label: '收藏用户', href: `/person/${id}/collections`, active: tab === 'collections' },
    ],
    facets: (tab === 'works' || tab === 'voice')
      ? [
          {
            title: '类型',
            options: [
              { label: '全部', href: tab === 'voice' ? `/person/${id}/works/voice` : `/person/${id}/works`, active: true },
              { label: '动画 (68)', href: tab === 'voice' ? `/person/${id}/works/voice/anime` : `/person/${id}/works/anime`, active: false },
              { label: '游戏 (24)', href: tab === 'voice' ? `/person/${id}/works/voice/game` : `/person/${id}/works/game`, active: false },
            ],
          },
          ...(tab === 'works'
            ? [
                {
                  title: '职位',
                  options: [
                    { label: '全部', href: `/person/${id}/works`, active: true },
                    { label: '导演 (4)', href: `/person/${id}/works/position/2`, active: false },
                    { label: '分镜 (19)', href: `/person/${id}/works/position/3`, active: false },
                    { label: '演出 (22)', href: `/person/${id}/works/position/4`, active: false },
                    { label: '原画 (38)', href: `/person/${id}/works/position/15`, active: false },
                  ],
                },
              ]
            : []),
        ]
      : [],
    sortOptions: tab === 'works'
      ? [
          { label: '按日期', href: `/person/${id}/works?sort=date`, active: !url.includes('sort=rank') },
          { label: '按排名', href: `/person/${id}/works?sort=rank`, active: url.includes('sort=rank') },
        ]
      : [],
    works: [
      {
        subjectId: '400602',
        title: '葬送的芙莉莲',
        subtitle: '葬送のフリーレン',
        cover: '/covers/frieren.jpg',
        category: 'anime',
        roles: isSeiyuu ? ['主题歌演出'] : ['导演', '分镜', '演出'],
        info: '28话 / 2023年9月29日 / MADHOUSE',
        score: 8.5,
        votes: 36998,
        rank: 43,
        collectedStatus: '在看',
        actors: [],
        spoiler: false,
      },
      {
        subjectId: '485936',
        title: '孤独摇滚！',
        subtitle: 'ぼっち・ざ・ろっく！',
        cover: '/covers/bocchi.jpg',
        category: 'anime',
        roles: isSeiyuu ? ['配角'] : ['导演', '分镜', '演出'],
        info: '12话 / 2022年10月8日 / CloverWorks',
        score: 8.4,
        votes: 42150,
        rank: 65,
        collectedStatus: '看过',
        actors: [],
        spoiler: false,
      },
      {
        subjectId: '424663',
        title: '药屋少女的呢喃',
        subtitle: '薬屋のひとりごと',
        cover: '/covers/kusuriya.jpg',
        category: 'anime',
        roles: isSeiyuu ? ['配角'] : ['原画'],
        info: '24话 / 2023年10月21日 / TOHO × OLM',
        score: 8.0,
        votes: 24890,
        rank: 218,
        collectedStatus: '在看',
        actors: [],
        spoiler: false,
      },
      {
        subjectId: '414467',
        title: '迷宫饭',
        subtitle: 'ダンジョン飯',
        cover: '/covers/meshi.jpg',
        category: 'anime',
        roles: ['原画'],
        info: '24话 / 2024年1月4日 / TRIGGER',
        score: 8.5,
        votes: 28410,
        rank: 51,
        collectedStatus: '',
        actors: [],
        spoiler: false,
      },
    ],
    voicePairs: isSeiyuu
      ? [
          {
            character: { id: '86246', name: 'フリーレン', nameCn: '芙莉莲', avatar: '/covers/c30.jpg', url: '/character/86246' },
            subjects: [
              { id: '400602', title: '葬送的芙莉莲', subtitle: '葬送のフリーレン', cover: '/covers/frieren.jpg', role: '主角', collectedStatus: '在看' },
              { id: '515759', title: '葬送的芙莉莲 第二季', subtitle: '葬送のフリーレン 第2期', cover: '/covers/c36.jpg', role: '主角', collectedStatus: '想看' },
            ],
          },
          {
            character: { id: '101201', name: '玉葉妃', nameCn: '玉叶妃', avatar: '/covers/c28.jpg', url: '/character/101201' },
            subjects: [
              { id: '424663', title: '药屋少女的呢喃', subtitle: '薬屋のひとりごと', cover: '/covers/kusuriya.jpg', role: '配角', collectedStatus: '在看' },
            ],
          },
        ]
      : [],
    relations: [],
    collabs: [
      { id: '20118', name: 'Evan Call', avatar: '/covers/c25.jpg', url: '/person/20118', countText: 'x14', jobs: ['作曲', '编曲'] },
      { id: '28040', name: '長澤礼子', avatar: '/covers/c26.jpg', url: '/person/28040', countText: 'x11', jobs: ['人物设定', '总作画监督'] },
      { id: '42100', name: '藤本航己', avatar: '/covers/c27.jpg', url: '/person/42100', countText: 'x9', jobs: ['分镜', '演出', '原画'] },
      { id: '19147', name: '鈴木智尋', avatar: '/covers/c29.jpg', url: '/person/19147', countText: 'x6', jobs: ['系列构成', '脚本'] },
    ],
    photos: [
      { id: 'ph1', src: isSeiyuu ? '/covers/c24.jpg' : '/covers/c21.jpg', href: '/covers/c21.jpg', caption: '访谈肖像照' },
    ],
    collectors: [
      { id: 'u2', name: 'minex', avatar: '/covers/c40.jpg', url: '/user/u2', time: '42 分钟前' },
      { id: 'neo', name: 'neo', avatar: '/covers/c42.jpg', url: '/user/neo', time: '3 小时前' },
    ],
    recentCollectors: [
      { id: 'u2', name: 'minex', avatar: '/covers/c40.jpg', url: '/user/u2', time: '42 分钟前' },
    ],
    recommendedIndices: [
      { id: '105856', title: '新生代演出家与作画班底观察目录', url: '/index/105856', authorName: '冴えない彼女', authorUrl: '/user/tsugumi_dev', avatar: '/covers/c02.jpg' },
    ],
    floors: buildMockFloors('2'),
    replyForm: {
      canReply: true,
      action: `/person/${id}/new_reply`,
      formhash: 'devmockgh',
      lastview: '1795833128',
    },
    pagination: { current: 1, totalText: '', prevHref: '', nextHref: '', pages: [] },
    user: devViewer,
  }
}

export function createDevMockTopic(url = '/ep/1227018'): TopicPageData {
  const clean = url.split(/[?#]/)[0].replace(/\/+$/, '')
  let kind: TopicViewKind = 'group-topic'
  let id = '468784'

  const epM = clean.match(/^\/(?:subject\/)?ep\/(\d+)$/)
  const grpM = clean.match(/^\/group\/topic\/(\d+)$/)
  const subM = clean.match(/^\/subject\/topic\/(\d+)$/)
  const blogM = clean.match(/^\/blog\/(\d+)$/)

  if (epM) {
    kind = 'ep'
    id = epM[1]
  }
  else if (grpM) {
    kind = 'group-topic'
    id = grpM[1]
  }
  else if (subM) {
    kind = 'subject-topic'
    id = subM[1]
  }
  else if (blogM) {
    kind = 'blog'
    id = blogM[1]
  }

  const devViewer = {
    id: 'tsugumi_dev',
    name: '冴えない彼女',
    avatar: '/covers/c02.jpg',
    url: '/user/tsugumi_dev',
    isLoggedIn: true,
    gh: 'devmockgh',
    notifyCount: 2,
  }

  if (kind === 'ep') {
    const eps = buildMockEps(28, 18, 1227000)
    const curEp = eps.find(e => e.id === id) || eps[17]
    return {
      kind: 'ep',
      id: curEp.id,
      url,
      title: `ep.${Number(curEp.code)} ${curEp.titleCn || curEp.titleJp}`,
      subtitle: curEp.titleJp,
      publishedAt: curEp.airDate,
      readingMeta: `首播: ${curEp.airDate} · 时长: ${curEp.duration}`,
      tags: [],
      parentContext: {
        kind: 'subject',
        id: '400602',
        title: '葬送的芙莉莲',
        subtitle: '葬送のフリーレン',
        cover: '/covers/frieren.jpg',
        url: '/subject/400602',
        extraLinks: [
          { label: '返回条目主页', href: '/subject/400602' },
        ],
      },
      author: null,
      bodyHtml: `<p>为取得前往灵魂长眠之地“奥雷奥尔”所需的北方高原通行资格，芙莉莲与菲伦抵达魔法都市欧伊萨斯特参加三年一度的一级魔法使选拔测验。第一场测验要求各三人小队在日落前捕获栖息于考场森林中的高速魔鸟“陨铁鸟”……</p>`,
      opPostId: '',
      opLikes: [],
      sideEpisodes: eps.map(e => ({
        id: e.id,
        code: `ep.${Number(e.code)}`,
        title: e.titleCn || e.titleJp,
        url: `/ep/${e.id}`,
        status: e.status,
        active: e.id === curEp.id,
      })),
      relatedSubjects: [],
      floors: buildMockFloors('u1'),
      replyForm: {
        canReply: true,
        action: `/subject/ep/${curEp.id}/new_reply`,
        formhash: 'devmockgh',
        lastview: '1795833148',
      },
      user: devViewer,
    }
  }

  if (kind === 'blog') {
    return {
      kind: 'blog',
      id,
      url,
      title: '重看芙莉莲：在勇者死后的世界里，我们如何丈量漫长的告别',
      subtitle: '',
      publishedAt: '2026-10-25 22:18',
      readingMeta: '6 分钟阅读',
      tags: [
        { name: '动画考据', href: '/user/863286/blog/tag/动画考据' },
        { name: '演出笔记', href: '/user/863286/blog/tag/演出笔记' },
      ],
      parentContext: {
        kind: 'user',
        id: '863286',
        title: '冬萤 的日志专栏',
        subtitle: '@863286',
        cover: '/covers/c22.jpg',
        url: '/user/863286/blog',
        extraLinks: [
          { label: '作者时光机', href: '/user/863286' },
          { label: '全部日志', href: '/user/863286/blog' },
        ],
      },
      author: {
        id: '863286',
        name: '冬萤',
        avatar: '/covers/c22.jpg',
        url: '/user/863286',
        sign: '把每一帧喜欢的空镜记在纸上',
      },
      bodyHtml: `<p>距离第一集两小时特别篇播出已经过去许久，再回看《葬送的芙莉莲》，本作最迷人的叙事结构依然在于它把传统勇者奇幻的“终点”当成了故事真正的起点。</p>
      <p>在斋藤圭一郎监督的调度下，时间不再是一个抽象的数字（“勇者死后 50 年”），而是被拆解成了大量具象的生活切面：生锈的铜像、长满蓝月草的废墟塔楼、菲伦一年高过一年的视线高度，以及每到一处村落时当地老人早已模糊的传说。</p>
      <div class="quote"><q>原来那短短十年的冒险，占不到我人生的百分之一，却改变了我往后全部的旅途。</q></div>
      <p>动画组尤为克制地控制了煽情的阀值——越是重大的离别，镜头越是冷静地拉开距离，让风声、脚步声与 <a href="/person/20118">Evan Call</a> 的鲁特琴自然流淌。这种留白让观众自己完成了情感的共振。</p>`,
      opPostId: '',
      opLikes: [],
      sideEpisodes: [],
      relatedSubjects: [
        { id: '400602', title: '葬送的芙莉莲', subtitle: '葬送のフリーレン', cover: '/covers/frieren.jpg', url: '/subject/400602' },
        { id: '305429', title: '葬送的芙莉莲 原作漫画', subtitle: '葬送のフリーレン', cover: '/covers/c18.jpg', url: '/subject/305429' },
      ],
      floors: buildMockFloors('863286'),
      replyForm: {
        canReply: true,
        action: `/blog/entry/${id}/new_reply`,
        formhash: 'devmockgh',
        lastview: '1795833148',
      },
      user: devViewer,
    }
  }

  if (kind === 'subject-topic') {
    return {
      kind: 'subject-topic',
      id,
      url,
      title: '一级魔法使选拔篇各考官实力梯队与魔法体系考据',
      subtitle: '葬送的芙莉莲',
      publishedAt: '2026-10-02 19:30',
      readingMeta: '',
      tags: [],
      parentContext: {
        kind: 'subject',
        id: '400602',
        title: '葬送的芙莉莲',
        subtitle: '葬送のフリーレン',
        cover: '/covers/frieren.jpg',
        url: '/subject/400602',
        extraLinks: [
          { label: '返回条目主页', href: '/subject/400602' },
          { label: '条目讨论版', href: '/subject/400602/board' },
        ],
      },
      author: {
        id: 'u5',
        name: '二次元大王',
        avatar: '/covers/c30.jpg',
        url: '/user/u5',
        sign: '设定党考据人',
      },
      bodyHtml: `<p>结合动画第 18~26 话的战斗分镜细节与漫画设定，整理一下一级魔法使选拔篇中人类魔法体系的核心逻辑：<strong>“魔法是想象的世界”</strong>。</p>
      <p>正因为无法想象自己在雨中战胜操控巨量水体的魔法使，高阶魔力者也可能被克制；反过来，<a href="/character/129042">尤蓓尔</a>这种凭直觉理解“布和头发本来就是用来剪断的”异类，反而能无视防御术式的复杂度直接切开不动外套。</p>`,
      opPostId: '289195',
      opLikes: [
        { value: '80', emoji: '41', total: 34, usersText: 'lipu_314、云栗 等 34 人', selected: false, href: '' },
      ],
      opLikeTarget: { type: '10', mainId: id || '29079', relatedId: '289195' },
      sideEpisodes: [],
      relatedSubjects: [],
      floors: buildMockFloors('u5'),
      replyForm: {
        canReply: true,
        action: `/subject/topic/${id}/new_reply`,
        formhash: 'devmockgh',
        lastview: '1795833148',
      },
      user: devViewer,
    }
  }

  // 默认：`group-topic`
  return {
    kind: 'group-topic',
    id,
    url,
    title: '社区化开发 UI/UX 改造：什么样的点格子与逛帖体验最顺手？',
    subtitle: '番组开发',
    publishedAt: '2026-11-20 20:15',
    readingMeta: '',
    tags: [],
    parentContext: {
      kind: 'group',
      id: 'dev',
      title: '番组开发',
      subtitle: 'Bangumi 小组',
      cover: '/covers/c26.jpg',
      url: '/group/dev',
      extraLinks: [
        { label: '茶话会热帖', href: '/group/topic/457144' },
      ],
    },
    author: {
      id: 'sai',
      name: 'Sai',
      avatar: '/covers/c26.jpg',
      url: '/user/sai',
      sign: 'Awesome!',
    },
    bodyHtml: `<p>大家平时在 Bangumi 追番点完单集格子之后，最高频的下一步操作是什么？</p>
    <p>欢迎聊聊你在浏览 <a href="/subject/400602">条目页</a>、查看监督/原画的 <a href="/person/31113">人物作品表</a> 以及逛单集吐槽楼时最希望保留或强化的交互细节。</p>`,
    opPostId: '3771600',
    opLikes: [
      { value: '80', emoji: '41', total: 58, usersText: '云栗、lipu_314 等 58 人', selected: true, href: '' },
      { value: '79', emoji: '40', total: 12, usersText: 'neo 等 12 人', selected: false, href: '' },
    ],
    opLikeTarget: { type: '8', mainId: id || '468784', relatedId: '3771600' },
    sideEpisodes: [],
    relatedSubjects: [],
    floors: buildMockFloors('sai'),
    replyForm: {
      canReply: true,
      action: `/group/topic/${id}/new_reply`,
      formhash: 'devmockgh',
      lastview: '1795833148',
    },
    user: devViewer,
  }
}

// ============================================================================
// P4：五大频道门户 (`/anime` · `/book` · `/music` · `/game` · `/real`) 与超展开 (`/rakuen`)
// ============================================================================

export function createDevMockChannel(channel: ChannelSlug): ChannelPageData {
  const devViewer = {
    id: 'tsugumi_dev',
    name: '若叶夏目',
    avatar: '/covers/c02.jpg',
    url: '/user/tsugumi_dev',
    isLoggedIn: true,
    gh: 'devmockgh',
    notifyCount: 0,
  }

  const labelMap: Record<ChannelSlug, string> = {
    anime: '动画',
    book: '书籍',
    music: '音乐',
    game: '游戏',
    real: '三次元',
  }

  const trendingByChannel: Record<ChannelSlug, ChannelPageData['trending']> = {
    anime: [
      { id: '400602', title: '葬送的芙莉莲 第二季', cover: '/covers/frieren.jpg', watcherCount: 24244, watchersText: '24244 人关注', url: '/subject/400602' },
      { id: '414467', title: '迷宫饭', cover: '/covers/meshi.jpg', watcherCount: 18620, watchersText: '18620 人关注', url: '/subject/414467' },
      { id: '467461', title: '胆大党', cover: '/covers/dandadan.jpg', watcherCount: 16490, watchersText: '16490 人关注', url: '/subject/467461' },
      { id: '424663', title: '药屋少女的呢喃 第二季', cover: '/covers/kusuriya.jpg', watcherCount: 15110, watchersText: '15110 人关注', url: '/subject/424663' },
      { id: '485936', title: '败犬女主太多了！', cover: '/covers/makeine.jpg', watcherCount: 13840, watchersText: '13840 人关注', url: '/subject/485936' },
      { id: '305429', title: '孤独摇滚！剧场总集篇', cover: '/covers/bocchi.jpg', watcherCount: 12055, watchersText: '12055 人关注', url: '/subject/305429' },
      { id: '490112', title: '金牌得主', cover: '/covers/c12.jpg', watcherCount: 10430, watchersText: '10430 人关注', url: '/subject/490112' },
      { id: '502801', title: '少女乐队的呐喊', cover: '/covers/c14.jpg', watcherCount: 9820, watchersText: '9820 人关注', url: '/subject/502801' },
      { id: '515759', title: '小市民系列 第二季', cover: '/covers/c18.jpg', watcherCount: 8340, watchersText: '8340 人关注', url: '/subject/515759' },
      { id: '459283', title: '响吹吧！上低音号 第三季', cover: '/covers/c19.jpg', watcherCount: 7910, watchersText: '7910 人关注', url: '/subject/459283' },
      { id: '520101', title: '魔女与使魔', cover: '/covers/c02.jpg', watcherCount: 7240, watchersText: '7240 人关注', url: '/subject/520101' },
      { id: '520102', title: '天国大魔境', cover: '/covers/c05.jpg', watcherCount: 6810, watchersText: '6810 人关注', url: '/subject/520102' },
      { id: '520103', title: '平家物语', cover: '/covers/c07.jpg', watcherCount: 6150, watchersText: '6150 人关注', url: '/subject/520103' },
    ],
    book: [
      { id: '400602', title: '葬送的芙莉莲 (14)', cover: '/covers/c03.jpg', watcherCount: 6420, watchersText: '6420 人关注', url: '/subject/400602' },
      { id: '414467', title: '迷宫饭 世界导览完全版', cover: '/covers/c08.jpg', watcherCount: 5390, watchersText: '5390 人关注', url: '/subject/414467' },
      { id: '485936', title: '败犬女主太多了！第 8 卷', cover: '/covers/makeine.jpg', watcherCount: 4920, watchersText: '4920 人关注', url: '/subject/485936' },
      { id: '424663', title: '药屋少女的呢喃 文库 15', cover: '/covers/c04.jpg', watcherCount: 4210, watchersText: '4210 人关注', url: '/subject/424663' },
      { id: '467461', title: '藤本树短篇集 再见绘梨', cover: '/covers/c06.jpg', watcherCount: 3890, watchersText: '3890 人关注', url: '/subject/467461' },
      { id: '305429', title: '孤独摇滚！漫画第 7 卷', cover: '/covers/c15.jpg', watcherCount: 3420, watchersText: '3420 人关注', url: '/subject/305429' },
      { id: '490112', title: '金牌得主 原作漫画 (12)', cover: '/covers/c12.jpg', watcherCount: 2980, watchersText: '2980 人关注', url: '/subject/490112' },
      { id: '502801', title: '义妹生活 第 12 卷', cover: '/covers/c21.jpg', watcherCount: 2510, watchersText: '2510 人关注', url: '/subject/502801' },
      { id: '515759', title: '冬日冰菓名作短篇辑', cover: '/covers/c22.jpg', watcherCount: 2180, watchersText: '2180 人关注', url: '/subject/515759' },
      { id: '520201', title: '魂环 Spirit Circle 全集', cover: '/covers/c09.jpg', watcherCount: 1960, watchersText: '1960 人关注', url: '/subject/520201' },
      { id: '520202', title: '少女终末旅行 画集', cover: '/covers/c11.jpg', watcherCount: 1840, watchersText: '1840 人关注', url: '/subject/520202' },
      { id: '520203', title: '奇诺之旅 精选集', cover: '/covers/c13.jpg', watcherCount: 1720, watchersText: '1720 人关注', url: '/subject/520203' },
      { id: '520204', title: '横滨购物纪行 新装版', cover: '/covers/c17.jpg', watcherCount: 1610, watchersText: '1610 人关注', url: '/subject/520204' },
    ],
    music: [
      { id: '305429', title: '结束乐队 1st Album「結束バンド」', cover: '/covers/bocchi.jpg', watcherCount: 8920, watchersText: '8920 人关注', url: '/subject/305429' },
      { id: '400602', title: 'TVアニメ『葬送のフリーレン』Original Soundtrack', cover: '/covers/frieren.jpg', watcherCount: 7410, watchersText: '7410 人关注', url: '/subject/400602' },
      { id: '502801', title: 'TOGENASHI TOGEARI「棘アリ」', cover: '/covers/c14.jpg', watcherCount: 6180, watchersText: '6180 人关注', url: '/subject/502801' },
      { id: '485936', title: 'LOVE 2000 / 败犬女主 Cover Song Collection', cover: '/covers/makeine.jpg', watcherCount: 4860, watchersText: '4860 人关注', url: '/subject/485936' },
      { id: '467461', title: 'オトノケ - Creepy Nuts', cover: '/covers/dandadan.jpg', watcherCount: 4320, watchersText: '4320 人关注', url: '/subject/467461' },
      { id: '414467', title: 'Sleep Walking Orchestra - BUMP OF CHICKEN', cover: '/covers/meshi.jpg', watcherCount: 3910, watchersText: '3910 人关注', url: '/subject/414467' },
      { id: '424663', title: '花になって - 緑黄色社会', cover: '/covers/kusuriya.jpg', watcherCount: 3540, watchersText: '3540 人关注', url: '/subject/424663' },
      { id: '490112', title: 'BOW AND ARROW - 米津玄師', cover: '/covers/c12.jpg', watcherCount: 3290, watchersText: '3290 人关注', url: '/subject/490112' },
      { id: '459283', title: 'ReCoda - TRUE', cover: '/covers/c19.jpg', watcherCount: 2880, watchersText: '2880 人关注', url: '/subject/459283' },
      { id: '520301', title: '晴る - ヨルシカ', cover: '/covers/c02.jpg', watcherCount: 2650, watchersText: '2650 人关注', url: '/subject/520301' },
      { id: '520302', title: 'Anytime Anywhere - milet', cover: '/covers/c05.jpg', watcherCount: 2490, watchersText: '2490 人关注', url: '/subject/520302' },
      { id: '520303', title: '斜陽 - ヨルシカ', cover: '/covers/c07.jpg', watcherCount: 2310, watchersText: '2310 人关注', url: '/subject/520303' },
      { id: '520304', title: '青春コンプレックス', cover: '/covers/c09.jpg', watcherCount: 2140, watchersText: '2140 人关注', url: '/subject/520304' },
    ],
    game: [
      { id: '456693', title: '艾尔登法环 黄金树幽影', cover: '/covers/c16.jpg', watcherCount: 11420, watchersText: '11420 人关注', url: '/subject/456693' },
      { id: '490112', title: '暗喻幻想：ReFantazio', cover: '/covers/c01.jpg', watcherCount: 9630, watchersText: '9630 人关注', url: '/subject/490112' },
      { id: '502801', title: '博德之门 3', cover: '/covers/c10.jpg', watcherCount: 8890, watchersText: '8890 人关注', url: '/subject/502801' },
      { id: '515759', title: '魔法使之夜 高清重制版', cover: '/covers/c23.jpg', watcherCount: 7450, watchersText: '7450 人关注', url: '/subject/515759' },
      { id: '459283', title: '女神异闻录 3 Reload', cover: '/covers/c24.jpg', watcherCount: 6810, watchersText: '6810 人关注', url: '/subject/459283' },
      { id: '400602', title: '塞尔达传说 王国之泪', cover: '/covers/c25.jpg', watcherCount: 6320, watchersText: '6320 人关注', url: '/subject/400602' },
      { id: '414467', title: '十三机兵防卫圈', cover: '/covers/c27.jpg', watcherCount: 5490, watchersText: '5490 人关注', url: '/subject/414467' },
      { id: '424663', title: '动物井 ANIMAL WELL', cover: '/covers/c28.jpg', watcherCount: 4820, watchersText: '4820 人关注', url: '/subject/424663' },
      { id: '467461', title: '小丑牌 Balatro', cover: '/covers/c29.jpg', watcherCount: 4410, watchersText: '4410 人关注', url: '/subject/467461' },
      { id: '520401', title: '空洞骑士 Hollow Knight', cover: '/covers/c11.jpg', watcherCount: 4120, watchersText: '4120 人关注', url: '/subject/520401' },
      { id: '520402', title: '极乐迪斯科 最终剪辑版', cover: '/covers/c13.jpg', watcherCount: 3890, watchersText: '3890 人关注', url: '/subject/520402' },
      { id: '520403', title: '星际拓荒 Outer Wilds', cover: '/covers/c17.jpg', watcherCount: 3650, watchersText: '3650 人关注', url: '/subject/520403' },
      { id: '520404', title: '逆转裁判 123 成步堂精选集', cover: '/covers/c18.jpg', watcherCount: 3420, watchersText: '3420 人关注', url: '/subject/520404' },
    ],
    real: [
      { id: '456693', title: '重启人生', cover: '/covers/c20.jpg', watcherCount: 5820, watchersText: '5820 人关注', url: '/subject/456693' },
      { id: '490112', title: '流人 第四季 (Slow Horses)', cover: '/covers/c21.jpg', watcherCount: 4410, watchersText: '4410 人关注', url: '/subject/490112' },
      { id: '502801', title: '非自然死亡', cover: '/covers/c22.jpg', watcherCount: 4180, watchersText: '4180 人关注', url: '/subject/502801' },
      { id: '515759', title: '人生切割术 第二季', cover: '/covers/c23.jpg', watcherCount: 3920, watchersText: '3920 人关注', url: '/subject/515759' },
      { id: '459283', title: '机动搜查队 404', cover: '/covers/c24.jpg', watcherCount: 3560, watchersText: '3560 人关注', url: '/subject/459283' },
      { id: '400602', title: '风骚律师 第六季', cover: '/covers/c25.jpg', watcherCount: 3310, watchersText: '3310 人关注', url: '/subject/400602' },
      { id: '414467', title: '空灵之歌 纪录片特辑', cover: '/covers/c27.jpg', watcherCount: 2640, watchersText: '2640 人关注', url: '/subject/414467' },
      { id: '424663', title: '大豆田永久子与三个前夫', cover: '/covers/c28.jpg', watcherCount: 2490, watchersText: '2490 人关注', url: '/subject/424663' },
      { id: '467461', title: '幕府将军 Shōgun', cover: '/covers/c29.jpg', watcherCount: 2210, watchersText: '2210 人关注', url: '/subject/467461' },
      { id: '520501', title: '四重奏 Quartet', cover: '/covers/c03.jpg', watcherCount: 2080, watchersText: '2080 人关注', url: '/subject/520501' },
      { id: '520502', title: '勿言推理', cover: '/covers/c04.jpg', watcherCount: 1940, watchersText: '1940 人关注', url: '/subject/520502' },
      { id: '520503', title: '孤独的美食家 第十季', cover: '/covers/c06.jpg', watcherCount: 1810, watchersText: '1810 人关注', url: '/subject/520503' },
      { id: '520504', title: '东京大饭店', cover: '/covers/c08.jpg', watcherCount: 1690, watchersText: '1690 人关注', url: '/subject/520504' },
    ],
  }

  const facetMap: Record<ChannelSlug, ChannelPageData['facetGroups']> = {
    anime: [
      {
        label: '分类',
        items: [
          { label: 'TV', href: '/anime/browser/tv' },
          { label: 'WEB', href: '/anime/browser/web' },
          { label: 'OVA', href: '/anime/browser/ova' },
          { label: '剧场版', href: '/anime/browser/movie' },
          { label: '动态漫画', href: '/anime/browser/anime_comic' },
        ],
      },
      {
        label: '来源',
        items: [
          { label: '原创', href: '/anime/tag/原创' },
          { label: '漫画改', href: '/anime/tag/漫画改' },
          { label: '轻小说改', href: '/anime/tag/轻小说改' },
          { label: '游戏改', href: '/anime/tag/游戏改' },
        ],
      },
      {
        label: '题材',
        items: [
          { label: '奇幻', href: '/anime/tag/奇幻' },
          { label: '科幻', href: '/anime/tag/科幻' },
          { label: '日常', href: '/anime/tag/日常' },
          { label: '搞笑', href: '/anime/tag/搞笑' },
          { label: '恋爱', href: '/anime/tag/恋爱' },
          { label: '推理', href: '/anime/tag/推理' },
          { label: '音乐', href: '/anime/tag/音乐' },
          { label: '青春', href: '/anime/tag/青春' },
        ],
      },
      {
        label: '时间',
        items: ['2026', '2025', '2024', '2023', '2022', '2021', '2020'].map(y => ({
          label: `${y}年`,
          href: `/anime/browser/airtime/${y}`,
        })),
      },
    ],
    book: [
      {
        label: '分类',
        items: [
          { label: '漫画', href: '/book/browser/comic' },
          { label: '小说', href: '/book/browser/novel' },
          { label: '画集', href: '/book/browser/illustration' },
          { label: '绘本', href: '/book/browser/picture' },
        ],
      },
      {
        label: '题材',
        items: [
          { label: '奇幻', href: '/book/tag/奇幻' },
          { label: '悬疑', href: '/book/tag/悬疑' },
          { label: '青春', href: '/book/tag/青春' },
          { label: '百合', href: '/book/tag/百合' },
          { label: 'SF', href: '/book/tag/SF' },
        ],
      },
    ],
    music: [
      {
        label: '风格',
        items: [
          { label: 'OST', href: '/music/tag/OST' },
          { label: 'OP', href: '/music/tag/OP' },
          { label: 'ED', href: '/music/tag/ED' },
          { label: '角色歌', href: '/music/tag/角色歌' },
          { label: '同人音乐', href: '/music/tag/同人音乐' },
          { label: 'Vocaloid', href: '/music/tag/Vocaloid' },
        ],
      },
      {
        label: '年份',
        items: ['2026', '2025', '2024', '2023'].map(y => ({
          label: `${y}年`,
          href: `/music/browser/airtime/${y}`,
        })),
      },
    ],
    game: [
      {
        label: '平台',
        items: [
          { label: 'PC', href: '/game/browser/pc' },
          { label: 'NS', href: '/game/browser/ns' },
          { label: 'PS5', href: '/game/browser/ps5' },
          { label: 'Steam', href: '/game/tag/Steam' },
        ],
      },
      {
        label: '类型',
        items: [
          { label: 'RPG', href: '/game/tag/RPG' },
          { label: 'ACT', href: '/game/tag/ACT' },
          { label: 'AVG', href: '/game/tag/AVG' },
          { label: 'Galgame', href: '/game/tag/Galgame' },
          { label: '独立游戏', href: '/game/tag/独立游戏' },
        ],
      },
    ],
    real: [
      {
        label: '地区',
        items: [
          { label: '日剧', href: '/real/browser/jp' },
          { label: '欧美剧', href: '/real/browser/en' },
          { label: '华语剧', href: '/real/browser/cn' },
        ],
      },
      {
        label: '题材',
        items: [
          { label: '悬疑', href: '/real/tag/悬疑' },
          { label: '喜剧', href: '/real/tag/喜剧' },
          { label: '科幻', href: '/real/tag/科幻' },
          { label: '特摄', href: '/real/tag/特摄' },
        ],
      },
    ],
  }

  const label = labelMap[channel]
  const verb = getActionVerb(channel)
  return {
    channel,
    title: label,
    trendingSubtitle: '30 天内高热度焦点作品',
    trendingMoreUrl: `/${channel}/browser?sort=trends`,
    trending: trendingByChannel[channel],
    blogsMoreUrl: `/${channel}/blog`,
    blogs: [
      {
        id: '348102',
        title: `从镜头呼吸感看《葬送的芙莉莲》的时间流逝叙事与演出克制`,
        url: '/blog/348102',
        cover: '/covers/frieren.jpg',
        excerpt: '不同于传统奇幻公路片急于推进主线冲突，斋藤圭一郎在前半季大量使用了空镜、擦肩而过的季节物候与无台词蒙太奇，让观众切身感知精灵与人类截然不同的时间尺度。',
        authorName: '云栗',
        authorUrl: '/user/yunli',
        subjectId: '400602',
        subjectTitle: '葬送的芙莉莲',
        subjectUrl: '/subject/400602',
        time: '3 小时前',
        replies: 28,
      },
      {
        id: '348089',
        title: `《迷宫饭》生态学设计笔记：为什么魔物料理让人彻底信服？`,
        url: '/blog/348089',
        cover: '/covers/meshi.jpg',
        excerpt: '九井谅子最惊艳的地方在于并非拿现实食材硬套奇幻名字，而是先建立地下城能量循环食物链，再顺理成章推导出寄生虫、甲壳油脂与烹饪技法。',
        authorName: 'lipu_314',
        authorUrl: '/user/lipu_314',
        subjectId: '414467',
        subjectTitle: '迷宫饭',
        subjectUrl: '/subject/414467',
        time: '昨天 21:40',
        replies: 19,
      },
      {
        id: '348051',
        title: `青春群像的失重与回响：《败犬女主太多了！》丰桥圣地与分镜拆解`,
        url: '/blog/348051',
        cover: '/covers/makeine.jpg',
        excerpt: 'A-1 Pictures 在光影色温上的细腻调度，把盛夏蝉鸣里的酸涩与自嘲拍出了剧场版级别的通透质感。',
        authorName: '二次元大王',
        authorUrl: '/user/u5',
        subjectId: '485936',
        subjectTitle: '败犬女主太多了！',
        subjectUrl: '/subject/485936',
        time: '2 天前',
        replies: 15,
      },
      {
        id: '347998',
        title: `摇滚现场的粗粝生命力：重听结束乐队首专的编曲细节与吉他音色`,
        url: '/blog/347998',
        cover: '/covers/bocchi.jpg',
        excerpt: '双吉他左右声道的错位呼应与贝斯根音推进，既保留了日系下北泽独立摇滚的锐度，又完美契合角色成长弧光。',
        authorName: 'neo',
        authorUrl: '/user/neo',
        subjectId: '305429',
        subjectTitle: '孤独摇滚！',
        subjectUrl: '/subject/305429',
        time: '3 天前',
        replies: 11,
      },
    ],
    friendWatch: [
      { subjectId: '400602', subjectTitle: '葬送的芙莉莲', cover: '/covers/frieren.jpg', url: '/subject/400602', friendName: '云栗', friendUrl: '/user/yunli', action: `在${verb}` },
      { subjectId: '414467', subjectTitle: '迷宫饭', cover: '/covers/meshi.jpg', url: '/subject/414467', friendName: 'lipu_314', friendUrl: '/user/lipu_314', action: `${verb}过` },
      { subjectId: '485936', subjectTitle: '败犬女主太多了！', cover: '/covers/makeine.jpg', url: '/subject/485936', friendName: 'Sai', friendUrl: '/user/sai', action: `在${verb}` },
      { subjectId: '305429', subjectTitle: '孤独摇滚！', cover: '/covers/bocchi.jpg', url: '/subject/305429', friendName: '二次元大王', friendUrl: '/user/u5', action: `${verb}过` },
    ],
    topics: [
      { id: '38201', title: '一级魔法使选拔篇的人类魔法体系整理与细节伏笔', url: '/subject/topic/38201', replies: 34, subjectId: '400602', subjectTitle: '葬送的芙莉莲', subjectUrl: '/subject/400602', authorName: '二次元大王', authorUrl: '/user/u5', date: '18 分钟前' },
      { id: '38194', title: '第 24 话迷宫变换分镜是不是致敬了经典奇幻跑团模组？', url: '/subject/topic/38194', replies: 18, subjectId: '414467', subjectTitle: '迷宫饭', subjectUrl: '/subject/414467', authorName: 'lipu_314', authorUrl: '/user/lipu_314', date: '1 小时前' },
      { id: '38180', title: '八奈见杏菜全剧便利店零食与卡路里完全统计表', url: '/subject/topic/38180', replies: 42, subjectId: '485936', subjectTitle: '败犬女主太多了！', subjectUrl: '/subject/485936', authorName: '云栗', authorUrl: '/user/yunli', date: '3 小时前' },
      { id: '38162', title: '高速婆婆篇这几卡背动原画太神了，来猜猜原画师阵容', url: '/subject/topic/38162', replies: 25, subjectId: '467461', subjectTitle: '胆大党', subjectUrl: '/subject/467461', authorName: 'neo', authorUrl: '/user/neo', date: '昨天' },
      { id: '38149', title: '猫猫在后宫篇推理链条的时间线梳理', url: '/subject/topic/38149', replies: 12, subjectId: '424663', subjectTitle: '药屋少女的呢喃', subjectUrl: '/subject/424663', authorName: 'Sai', authorUrl: '/user/sai', date: '2 天前' },
    ],
    facetGroups: facetMap[channel],
    user: devViewer,
  }
}

export function createDevMockRakuen(url: string): RakuenPageData {
  const parsed = new URL(url || '/rakuen/topiclist', 'https://bgm.tv')
  const rawType = parsed.searchParams.get('type') || ''
  const rawFilter = parsed.searchParams.get('filter') || ''

  const allItems: RakuenTopicItem[] = [
    {
      uidKey: 'group_454188',
      kind: 'group',
      id: '454188',
      title: '社区化开发 UI/UX 改造：什么样的点格子与逛帖体验最顺手？',
      rakuenHref: '/rakuen/topic/group/454188',
      canonicalUrl: '/group/topic/454188',
      replies: 58,
      time: '4 分钟前',
      avatar: '/covers/c26.jpg',
      sourceTitle: '番组开发',
      sourceUrl: '/group/dev',
      authorId: 'sai',
      authorName: 'Sai',
    },
    {
      uidKey: 'ep_1227018',
      kind: 'ep',
      id: '1227018',
      title: 'ep.18 一级魔法使选拔测验',
      rakuenHref: '/rakuen/topic/ep/1227018',
      canonicalUrl: '/ep/1227018',
      replies: 146,
      time: '11 分钟前',
      avatar: '/covers/frieren.jpg',
      sourceTitle: '葬送的芙莉莲',
      sourceUrl: '/subject/400602',
      authorId: '',
      authorName: '',
    },
    {
      uidKey: 'subject_38201',
      kind: 'subject',
      id: '38201',
      title: '一级魔法使选拔篇的人类魔法体系整理与细节伏笔',
      rakuenHref: '/rakuen/topic/subject/38201',
      canonicalUrl: '/subject/topic/38201',
      replies: 34,
      time: '19 分钟前',
      avatar: '/covers/c30.jpg',
      sourceTitle: '葬送的芙莉莲',
      sourceUrl: '/subject/400602',
      authorId: 'u5',
      authorName: '二次元大王',
    },
    {
      uidKey: 'group_457144',
      kind: 'group',
      id: '457144',
      title: '周末深夜食堂：大家今晚看番的时候都在吃什么宵夜？',
      rakuenHref: '/rakuen/topic/group/457144',
      canonicalUrl: '/group/topic/457144',
      replies: 92,
      time: '27 分钟前',
      avatar: '/covers/c02.jpg',
      sourceTitle: '靠谱人生茶话会',
      sourceUrl: '/group/boring',
      authorId: 'yunli',
      authorName: '云栗',
    },
    {
      uidKey: 'crt_75201',
      kind: 'crt',
      id: '75201',
      title: '芙莉莲 / フリーレン',
      rakuenHref: '/rakuen/topic/crt/75201',
      canonicalUrl: '/character/75201',
      replies: 83,
      time: '42 分钟前',
      avatar: '/covers/frieren.jpg',
      sourceTitle: '虚拟角色',
      sourceUrl: '/character/75201',
      authorId: '',
      authorName: '',
    },
    {
      uidKey: 'prsn_31113',
      kind: 'prsn',
      id: '31113',
      title: '斋藤圭一郎 / 斎藤圭一郎',
      rakuenHref: '/rakuen/topic/prsn/31113',
      canonicalUrl: '/person/31113',
      replies: 29,
      time: '1 小时前',
      avatar: '/covers/bocchi.jpg',
      sourceTitle: '现实人物',
      sourceUrl: '/person/31113',
      authorId: '',
      authorName: '',
    },
    {
      uidKey: 'blog_348102',
      kind: 'blog',
      id: '348102',
      title: '从镜头呼吸感看《葬送的芙莉莲》的时间流逝叙事与演出克制',
      rakuenHref: '/blog/348102',
      canonicalUrl: '/blog/348102',
      replies: 28,
      time: '2 小时前',
      avatar: '/covers/c02.jpg',
      sourceTitle: '云栗 的日志',
      sourceUrl: '/user/yunli',
      authorId: 'yunli',
      authorName: '云栗',
    },
    {
      uidKey: 'ep_1289012',
      kind: 'ep',
      id: '1289012',
      title: 'ep.12 红龙大决战与炎龙料理',
      rakuenHref: '/rakuen/topic/ep/1289012',
      canonicalUrl: '/ep/1289012',
      replies: 118,
      time: '2 小时前',
      avatar: '/covers/meshi.jpg',
      sourceTitle: '迷宫饭',
      sourceUrl: '/subject/414467',
      authorId: '',
      authorName: '',
    },
    {
      uidKey: 'group_457101',
      kind: 'group',
      id: '457101',
      title: '2026 秋季新番开播满一月，有哪些超出预期的黑马原创或漫改？',
      rakuenHref: '/rakuen/topic/group/457101',
      canonicalUrl: '/group/topic/457101',
      replies: 64,
      time: '3 小时前',
      avatar: '/covers/makeine.jpg',
      sourceTitle: '新番咖啡厅',
      sourceUrl: '/group/anime',
      authorId: 'lipu_314',
      authorName: 'lipu_314',
    },
  ]

  const filtered = allItems.filter((it) => {
    if (rawType === 'group' || rawType === 'my_group')
      return it.kind === 'group'
    if (rawType === 'subject')
      return it.kind === 'subject'
    if (rawType === 'ep')
      return it.kind === 'ep'
    if (rawType === 'mono') {
      if (rawFilter === 'character')
        return it.kind === 'crt'
      if (rawFilter === 'person')
        return it.kind === 'prsn'
      return it.kind === 'crt' || it.kind === 'prsn'
    }
    return true
  })

  return {
    isShellOnly: false,
    filterState: {
      type: rawType,
      filter: rawFilter,
      url: `/rakuen/topiclist${parsed.search || ''}`,
    },
    items: filtered,
    user: {
      id: 'tsugumi_dev',
      name: '若叶夏目',
      avatar: '/covers/c02.jpg',
      url: '/user/tsugumi_dev',
      isLoggedIn: true,
      gh: 'devmockgh',
      notifyCount: 0,
    },
  }
}

export function createDevMockMonoPortal(url = '/mono'): MonoPortalPageData {
  const parsed = new URL(url, 'https://bgm.tv')
  const mode = parsed.pathname === '/character'
    ? 'character'
    : parsed.pathname === '/person'
      ? 'person'
      : 'overview'

  const devUser = {
    id: 'tsugumi_dev',
    name: '若叶夏目',
    avatar: '/covers/c02.jpg',
    url: '/user/tsugumi_dev',
    isLoggedIn: true,
    gh: 'devmockgh',
    notifyCount: 0,
  }

  if (mode === 'overview') {
    return {
      mode: 'overview',
      url,
      title: '人物频道',
      mainSections: [
        {
          title: '近期注目角色',
          countText: '',
          moreUrl: '/character',
          kind: 'character',
          items: [
            { id: '75201', kind: 'character', name: 'フリーレン', nameCn: '芙莉莲', avatar: '/covers/c03.jpg', url: '/character/75201' },
            { id: '75202', kind: 'character', name: 'フェルン', nameCn: '菲伦', avatar: '/covers/c04.jpg', url: '/character/75202' },
            { id: '75203', kind: 'character', name: 'シュタルク', nameCn: '休塔尔克', avatar: '/covers/c08.jpg', url: '/character/75203' },
            { id: '86246', kind: 'character', name: 'マルシル', nameCn: '玛露希尔', avatar: '/covers/meshi.jpg', url: '/character/86246' },
            { id: '88101', kind: 'character', name: '猫猫', nameCn: '猫猫', avatar: '/covers/kusuriya.jpg', url: '/character/88101' },
            { id: '91012', kind: 'character', name: '八奈見杏菜', nameCn: '八奈见杏菜', avatar: '/covers/makeine.jpg', url: '/character/91012' },
          ],
        },
        {
          title: '近期注目人物',
          countText: '',
          moreUrl: '/person',
          kind: 'person',
          items: [
            { id: '7575', kind: 'person', name: '種﨑敦美', nameCn: '种崎敦美', avatar: '/covers/c22.jpg', url: '/person/7575' },
            { id: '20118', kind: 'person', name: 'Evan Call', nameCn: '埃文·考尔', avatar: '/covers/c38.jpg', url: '/person/20118' },
            { id: '36108', kind: 'person', name: '斎藤圭一郎', nameCn: '斋藤圭一郎', avatar: '/covers/c19.jpg', url: '/person/36108' },
            { id: '4765', kind: 'person', name: '花澤香菜', nameCn: '花泽香菜', avatar: '/covers/c15.jpg', url: '/person/4765' },
            { id: '2481', kind: 'person', name: '京都アニメーション', nameCn: '京都动画', avatar: '/covers/c12.jpg', url: '/person/2481' },
            { id: '6724', kind: 'person', name: '市ノ瀬加那', nameCn: '市之濑加那', avatar: '/covers/c21.jpg', url: '/person/6724' },
          ],
        },
        {
          title: '最受欢迎角色',
          countText: '',
          moreUrl: '/character?orderby=collects',
          kind: 'character',
          items: [
            { id: '12393', kind: 'character', name: '牧瀬紅莉栖', nameCn: '牧濑红莉栖', avatar: '/covers/c26.jpg', url: '/character/12393' },
            { id: '706', kind: 'character', name: '戦場ヶ原ひたぎ', nameCn: '战场原黑仪', avatar: '/covers/c24.jpg', url: '/character/706' },
            { id: '75201', kind: 'character', name: 'フリーレン', nameCn: '芙莉莲', avatar: '/covers/frieren.jpg', url: '/character/75201' },
            { id: '304', kind: 'character', name: '綾波レイ', nameCn: '绫波丽', avatar: '/covers/c27.jpg', url: '/character/304' },
            { id: '88102', kind: 'character', name: '後藤ひとり', nameCn: '后藤一里', avatar: '/covers/bocchi.jpg', url: '/character/88102' },
            { id: '75204', kind: 'character', name: 'ヒンメル', nameCn: '辛美尔', avatar: '/covers/c36.jpg', url: '/character/75204' },
          ],
        },
        {
          title: '最受欢迎人物',
          countText: '',
          moreUrl: '/person?orderby=collects',
          kind: 'person',
          items: [
            { id: '2481', kind: 'person', name: '京都アニメーション', nameCn: '京都动画', avatar: '/covers/c12.jpg', url: '/person/2481' },
            { id: '4765', kind: 'person', name: '花澤香菜', nameCn: '花泽香菜', avatar: '/covers/c15.jpg', url: '/person/4765' },
            { id: '7575', kind: 'person', name: '種﨑敦美', nameCn: '种崎敦美', avatar: '/covers/c22.jpg', url: '/person/7575' },
            { id: '1466', kind: 'person', name: '奈須きのこ', nameCn: '奈须蘑菇', avatar: '/covers/c23.jpg', url: '/person/1466' },
            { id: '603', kind: 'person', name: 'MADHOUSE', nameCn: 'MADHOUSE', avatar: '/covers/c03.jpg', url: '/person/603' },
            { id: '36108', kind: 'person', name: '斎藤圭一郎', nameCn: '斋藤圭一郎', avatar: '/covers/c19.jpg', url: '/person/36108' },
          ],
        },
      ],
      sideSections: [
        {
          title: '今日生日角色',
          countText: 'x57',
          moreUrl: '/character?month=11&day=28',
          kind: 'character',
          items: [
            { id: '382', kind: 'character', name: '綾瀬みか', nameCn: '', avatar: '/covers/c11.jpg', url: '/character/382' },
            { id: '1730', kind: 'character', name: '星村眞姫那', nameCn: '', avatar: '/covers/c14.jpg', url: '/character/1730' },
            { id: '6505', kind: 'character', name: '菊丸英二', nameCn: '', avatar: '/covers/c16.jpg', url: '/character/6505' },
            { id: '16491', kind: 'character', name: 'クライン', nameCn: '', avatar: '/covers/c17.jpg', url: '/character/16491' },
          ],
        },
        {
          title: '今日生日人物',
          countText: 'x81',
          moreUrl: '/person?month=11&day=28',
          kind: 'person',
          items: [
            { id: '1466', kind: 'person', name: '奈須きのこ', nameCn: '', avatar: '/covers/c23.jpg', url: '/person/1466' },
            { id: '304', kind: 'person', name: '明田川進', nameCn: '', avatar: '/covers/c25.jpg', url: '/person/304' },
            { id: '386', kind: 'person', name: '井上敏樹', nameCn: '', avatar: '/covers/c28.jpg', url: '/person/386' },
            { id: '2502', kind: 'person', name: '林一哉', nameCn: '', avatar: '/covers/c29.jpg', url: '/person/2502' },
          ],
        },
        {
          title: '新入虚构角色',
          countText: '',
          moreUrl: '/character',
          kind: 'character',
          items: [
            { id: '75201', kind: 'character', name: '芙莉莲', nameCn: '', avatar: '/covers/frieren.jpg', url: '/character/75201' },
            { id: '86246', kind: 'character', name: '玛露希尔', nameCn: '', avatar: '/covers/meshi.jpg', url: '/character/86246' },
          ],
        },
        {
          title: '新入现实人物',
          countText: '',
          moreUrl: '/person',
          kind: 'person',
          items: [
            { id: '36108', kind: 'person', name: '斎藤圭一郎', nameCn: '', avatar: '/covers/c19.jpg', url: '/person/36108' },
            { id: '20118', kind: 'person', name: 'Evan Call', nameCn: '', avatar: '/covers/c38.jpg', url: '/person/20118' },
          ],
        },
      ],
      sortOptions: [],
      facets: [],
      directoryItems: [],
      pagination: { current: 1, totalText: '', prevHref: '', nextHref: '', pages: [] },
      user: devUser,
    }
  }

  const basePath = mode === 'character' ? '/character' : '/person'
  const curOrderBy = parsed.searchParams.get('orderby') || ''
  const curType = parsed.searchParams.get('type') || ''
  const curGender = parsed.searchParams.get('gender') || ''

  const allDirItems = mode === 'character'
    ? [
        { id: '12393', kind: 'character' as const, name: '牧瀬紅莉栖', nameCn: '牧濑红莉栖', avatar: '/covers/c26.jpg', jobs: ['角色'], info: '性别 女 / 生日 7月25日 / 血型 A型 / 身高 160cm', comments: 369, url: '/character/12393' },
        { id: '75201', kind: 'character' as const, name: 'フリーレン', nameCn: '芙莉莲', avatar: '/covers/frieren.jpg', jobs: ['角色'], info: '性别 女 / 种族 精灵 / 一级魔法使', comments: 412, url: '/character/75201' },
        { id: '706', kind: 'character' as const, name: '戦場ヶ原ひたぎ', nameCn: '战场原黑仪', avatar: '/covers/c24.jpg', jobs: ['角色'], info: '性别 女 / 生日 7月7日 / 身高 165cm', comments: 359, url: '/character/706' },
        { id: '75204', kind: 'character' as const, name: 'ヒンメル', nameCn: '辛美尔', avatar: '/covers/c36.jpg', jobs: ['角色'], info: '性别 男 / 勇者小队 / 人类勇者', comments: 198, url: '/character/75204' },
        { id: '86246', kind: 'character' as const, name: 'マルシル', nameCn: '玛露希尔', avatar: '/covers/meshi.jpg', jobs: ['角色'], info: '性别 女 / 半精灵魔法学校才女', comments: 245, url: '/character/86246' },
        { id: '91012', kind: 'character' as const, name: '八奈見杏菜', nameCn: '八奈见杏菜', avatar: '/covers/makeine.jpg', jobs: ['角色'], info: '性别 女 / 生日 11月29日 / 石蕗高中文艺部', comments: 286, url: '/character/91012' },
      ]
    : [
        { id: '2481', kind: 'person' as const, name: '京都アニメーション', nameCn: '京都动画', avatar: '/covers/c12.jpg', jobs: ['制作人'], info: '成立 1981年 / 日本京都府宇治市', comments: 1790, url: '/person/2481' },
        { id: '7575', kind: 'person' as const, name: '種﨑敦美', nameCn: '种崎敦美', avatar: '/covers/c22.jpg', jobs: ['声优'], info: '性别 女 / 生日 9月27日 / 血型 A型', comments: 428, url: '/person/7575' },
        { id: '36108', kind: 'person' as const, name: '斎藤圭一郎', nameCn: '斋藤圭一郎', avatar: '/covers/c19.jpg', jobs: ['制作人'], info: '性别 男 / 生日 1月18日 / 动画监督・演出家', comments: 215, url: '/person/36108' },
        { id: '4765', kind: 'person' as const, name: '花澤香菜', nameCn: '花泽香菜', avatar: '/covers/c15.jpg', jobs: ['声优', '音乐人'], info: '性别 女 / 生日 2月25日 / 血型 AB型', comments: 892, url: '/person/4765' },
        { id: '20118', kind: 'person' as const, name: 'Evan Call', nameCn: '埃文·考尔', avatar: '/covers/c38.jpg', jobs: ['音乐人'], info: '性别 男 / 生日 6月30日 / 作曲・编曲', comments: 164, url: '/person/20118' },
        { id: '1466', kind: 'person' as const, name: '奈須きのこ', nameCn: '奈须蘑菇', avatar: '/covers/c23.jpg', jobs: ['作家'], info: '生日 11月28日 / 血型 O型 / TYPE-MOON', comments: 530, url: '/person/1466' },
      ]

  const filteredItems = allDirItems.filter((it) => {
    if (curGender === '1' && !it.info.includes('性别 男'))
      return false
    if (curGender === '2' && !it.info.includes('性别 女'))
      return false
    if (mode === 'person' && curType === '1' && !it.jobs.includes('声优'))
      return false
    if (mode === 'person' && curType === '4' && !it.jobs.includes('音乐人'))
      return false
    return true
  })

  if (curOrderBy === 'comment') {
    filteredItems.sort((a, b) => b.comments - a.comments)
  }

  return {
    mode,
    url,
    title: mode === 'character' ? '虚构角色索引' : '现实人物索引',
    mainSections: [],
    sideSections: [],
    sortOptions: [
      { label: '按收藏排序', href: `${basePath}?orderby=collects`, active: curOrderBy === 'collects' },
      { label: '按评论排序', href: `${basePath}?orderby=comment`, active: curOrderBy === 'comment' },
      { label: '按日期排序', href: `${basePath}?orderby=dateline`, active: curOrderBy === 'dateline' || !curOrderBy },
      { label: '按名称排序', href: `${basePath}?orderby=title`, active: curOrderBy === 'title' },
    ],
    facets: [
      {
        title: '类型',
        options: mode === 'character'
          ? [
              { label: '角色', href: '/character?type=1', active: curType === '1' },
              { label: '机体', href: '/character?type=2', active: curType === '2' },
              { label: '舰船', href: '/character?type=3', active: curType === '3' },
              { label: '组织机构', href: '/character?type=4', active: curType === '4' },
            ]
          : [
              { label: '声优', href: '/person?type=1', active: curType === '1' },
              { label: '漫画家', href: '/person?type=2', active: curType === '2' },
              { label: '绘师', href: '/person?type=7', active: curType === '7' },
              { label: '制作人', href: '/person?type=3', active: curType === '3' },
              { label: '音乐人', href: '/person?type=4', active: curType === '4' },
              { label: '作家', href: '/person?type=8', active: curType === '8' },
              { label: '演员', href: '/person?type=6', active: curType === '6' },
            ],
      },
      {
        title: '性别',
        options: [
          { label: '男性', href: `${basePath}?gender=1`, active: curGender === '1' },
          { label: '女性', href: `${basePath}?gender=2`, active: curGender === '2' },
        ],
      },
    ],
    directoryItems: filteredItems,
    pagination: {
      current: 1,
      totalText: '128',
      prevHref: '',
      nextHref: `${basePath}?page=2`,
      pages: [
        { label: '1', href: '', active: true },
        { label: '2', href: `${basePath}?page=2`, active: false },
        { label: '3', href: `${basePath}?page=3`, active: false },
      ],
    },
    user: devUser,
  }
}
