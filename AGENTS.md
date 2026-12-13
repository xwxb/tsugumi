# Tsugumi 开发与 UI 文案规范

供所有协作者与 AI Agent 在修改前端代码时遵守：

## 1. 界面文案去“AI 味”原则
- **禁止自证式说明**：不要在界面上向用户解释“支持 XX 语法 / 支持快捷键 / 浮窗查看 / 一键 XX / 点击此处即可 XX”等废话。该支持的能力直接做好即可，不需要在 UI 里自我表扬或写使用说明书。
- **文案克制短促**：按钮、标签、占位符和空态文案保持简短自然，贴近 Bangumi 原站语境（例如用 `回复...`、`写点什么...`、`吐槽...`，而不是 `写下你的考据、观感或吐槽...` 或 `输入回复内容（⌘/Ctrl + Enter 发送）...`）。
- **少用副标题与解释性小字**：非必要不堆叠 `<small>` / `.sec-hint` 教学段落。

## 2. 图标优先，Tooltip 兜底
- **能用图标表达清楚的操作，不要重复配文字**：例如表情按钮（笑脸图标）、回复按钮、清空按钮（垃圾桶图标）、贴贴入口（笑脸加号图标）、折叠/展开箭头等，直接用纯图标按钮即可。
- **有歧义时用 `title`（Tooltip）说明**：如果纯图标可能让用户困惑，把简短说明放进 `title` 属性，而不是把文字硬塞进按钮里。

## 3. 代码与构建约定
- 类型检查：`./node_modules/.bin/vue-tsc -p tsconfig.json --noEmit`
- 回归测试：`bun --bun x vitest run --root . --config vite.config.ts src/tests/regression.spec.ts`
- 完整构建：`bun scripts/prepare.ts && bun --bun x vite build --config vite.config.content.ts && bun --bun x vite build --config vite.config.bg.ts && bun scripts/check-size.ts`
