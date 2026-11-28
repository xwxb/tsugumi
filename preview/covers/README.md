# covers — 本地开发沙盒的 mock 封面素材

`vite.config.ts` 中 `publicDir: 'preview'` 会把整个 `preview/` 目录挂为本地 dev server 的静态资源根，`src/dev/mockData.ts` 里的 `/covers/xxx.jpg` 路径即读取本目录。

请自行将封面图片放入本目录（bocchi.jpg、c01~c49.jpg 等，与 mockData.ts 中的引用名对应）。本目录内容已通过 `.gitignore` 排除，不入仓库。
