<div align="center">

<p>
  <img src="assets/logo.svg" width="340" alt="Tsugumi Logo" />
</p>

**为 Bangumi 番组计划（bgm.tv / bangumi.tv / chii.in）打造的现代追番桌面与界面重绘扩展**

Chrome · Edge · Arc · Brave（Manifest V3）

[界面预览](#界面预览) · [主要特性](#主要特性) · [安装指南](#安装指南) · [本地开发与构建](#本地开发与构建) · [致谢](#致谢)

</div>

## 这是什么

Tsugumi 是一款面向 Bangumi 番组计划的浏览器扩展，在不改动原站数据结构的前提下，将原站页面重绘为一套温润、紧凑且高度可定制的现代单页工作台。

扩展通过 `document_start` 零闪烁守卫与独立的 `#tsugumi` Shadow DOM 挂载运行，**无需配置任何第三方后端或 API Token**，直接复用你在当前镜像域名（`bgm.tv` / `bangumi.tv` / `chii.in`）已有的浏览器登录态完成点格子、收藏评价、发帖回帖等全部操作；当访问尚未接管的后台设置或维基编辑页，或点击界面上的「原版」按钮时，可随时一键退回 Bangumi 原生界面。

## 界面预览

<table>
  <tr>
    <td colspan="2" align="center">
      <img src="assets/screenshots/home-poster.webp" alt="追番桌面（海报画廊视图）" width="100%" /><br />
      <sub>追番桌面：立式海报画廊 + 下方可自由增删、调宽与排序的桌面组件</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="assets/screenshots/home-compact.webp" alt="追番桌面（紧凑三列矩阵）" width="100%" /><br />
      <sub>紧凑三列视图：固定舞台高度，自适应排布多番进度与快捷 +1 打卡</sub>
    </td>
    <td width="50%" align="center">
      <img src="assets/screenshots/settings-custom.webp" alt="桌面与外观定制抽屉" width="100%" /><br />
      <sub>定制抽屉：组件编排、条目区块折叠/评分遮罩、多套色板与自定义 CSS</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="assets/screenshots/subject-detail.webp" alt="条目详情页" width="100%" /><br />
      <sub>条目详情页：提取封面主色渲染页面氛围，集成选集点格子矩阵、制作人员与吐槽箱</sub>
    </td>
    <td width="50%" align="center">
      <img src="assets/screenshots/browser-rank.webp" alt="排行榜与分类索引" width="100%" /><br />
      <sub>排行榜与全站检索：三列信息卡默认展示核心制作班底，支持多维筛选与四视图切换</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" align="center">
      <img src="assets/screenshots/rakuen-reader.webp" alt="超展开双栏阅读台" width="100%" /><br />
      <sub>超展开工作台：左列实时讨论流 + 右列原地阅读主楼、防剧透黑幕、贴贴与电视娘回帖</sub>
    </td>
    <td width="50%" align="center">
      <img src="assets/screenshots/user-dark.webp" alt="个人时光机（深色模式）" width="100%" /><br />
      <sub>个人时光机与收藏透视统计（暖黑深色模式）</sub>
    </td>
  </tr>
</table>

## 主要特性

- **可编排追番桌面**：在看列表支持「立式海报墙」与「紧凑三列矩阵」秒切，封面悬浮可一键直达条目吐槽箱；下方桌面内置每日放送、条目速达夹、小组热门话题、热门条目讨论、时间胶囊、时空管理局等积木组件，支持可视化增删、宽度切换与顺序调整。
- **若叶绿基底与封面余韵配色**：默认采用清爽耐看的若叶绿（Wakaba）暖纸底色与暖黑深色模式；进入条目页时可自动提取封面主色生成柔和环境色（支持「余韵联动」「仅条目动态」「全局固定」三档切换，亦可自选色板或输入任意 Hex 色值）。
- **细粒度防剧透与页面定制**：条目页支持将全站评分与分布图设为「正常显示 / 毛玻璃遮罩（悬停查看） / 彻底隐藏」，各内容区块均可独立设为默认展开、默认折叠或隐藏，并支持注入自定义 CSS。
- **全站核心路由无感切换**：统一接管首页 `/`、条目页 `/subject/:id`、五大频道门户（`/anime` · `/book` · `/music` · `/game` · `/real`）、人物频道与索引（`/mono` · `/character` · `/person`）、排行榜/标签/全站搜索、超展开 `/rakuen`、个人时光机 `/user/:uid` 全子页、角色/人物详情页以及单集/小组/条目讨论与日志页；自动识别三大镜像站硬编码链接，避免跨域名跳出掉登录。
- **免配置同源交互与 API 容灾**：直接复用原站同源接口同步单集看过/想看/抛弃、看到第 N 集、收藏状态与星级短评、时间胶囊吐槽、楼层与楼中楼回复及贴贴反应；当原站条目页偶发 `500` 错误时，自动降级至官方 `api.bgm.tv/v0` 组装页面数据。

## 安装指南

支持 Chrome、Edge、Arc、Brave 等所有 Chromium 内核浏览器，直接下载现成安装包即可使用，无需本地编译：

### 1. 下载并解压安装包

1. 前往本仓库右侧（或顶部）的 **Releases（发行版）** 页面，下载最新版本的 **`tsugumi-v*.zip`**。
2. 将压缩包解压到本地一个**固定文件夹**（例如 `Documents/Tsugumi`）。
   > 浏览器在运行期间会持续读取该文件夹，安装后请勿移动或删除它。

### 2. 加载到浏览器

1. 在浏览器地址栏打开扩展程序管理页：
   - **Chrome**：`chrome://extensions/`
   - **Edge**：`edge://extensions/`
   - **Arc / Brave**：`arc://extensions/` 或 `brave://extensions/`
2. 开启页面右上角（Edge 位于左侧边栏）的 **「开发者模式」（Developer mode）** 开关。
3. 点击左上角出现的 **「加载已解压的扩展程序」（Load unpacked）** 按钮。
4. 选中刚刚解压出来的文件夹（请确认选中的目录内直接包含 `manifest.json` 文件）。
5. 打开 [`https://bgm.tv`](https://bgm.tv)、[`https://bangumi.tv`](https://bangumi.tv) 或 [`https://chii.in`](https://chii.in) 即可直接使用。
   - 点击界面左下角的 **「原版」** 按钮，或点击浏览器右上角工具栏中的 Tsugumi 图标，可随时在新版界面与原版 Bangumi 之间一键切换。
   - **版本更新**：后续下载新版 `zip` 覆盖解压到原目录，回到扩展管理页点击 Tsugumi 卡片上的刷新图标 `↻` 并刷新网页即可生效（已保存的外观与桌面配置不会丢失）。

## 本地开发与构建

项目将「无状态原站 DOM 解析层（`src/parsers/*`）」与「Vue 3 + Pinia 视图主题层（`src/components/*`）」完全解耦，提供两种开发方式：

```bash
# 1. 启动本地独立沙盒（http://127.0.0.1:5173，内置全路由 Mock 数据，支持毫秒级 HMR 热更新）
bun run dev

# 2. 监听模式编译扩展脚本（修改源码后自动重新打包至 extension/dist/，方便在真实 bgm.tv 页面联调）
bun run build:watch

# 3. 运行解析器单元测试与 TypeScript / Vue 类型检查
bun run test
npx vue-tsc --noEmit

# 4. 生产构建并校验扩展包体积
bun run build
```

## 致谢

- 特别感谢 **[BewlyBewly](https://github.com/BewlyBewly/BewlyBewly)** 及其作者与社区贡献者。Tsugumi 最初「为经典社区换上一套像新标签页一样顺手的现代桌面」的想法、基于 Shadow DOM 的无侵入样式隔离方案，以及侧边悬浮导航轨、温润圆角层次与克制的过渡动效，都深受 BewlyBewly 的启发。
- 感谢 **[Bangumi 番组计划](https://bgm.tv)** 与 Sai，以及十余年来持续添砖加瓦的维基人与社区脚本/应用开发者们维护的纯粹社区氛围与开放 API。
