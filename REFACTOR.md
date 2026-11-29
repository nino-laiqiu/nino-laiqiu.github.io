# 开发与发布流程（标准步骤）

本站是从旧 Hexo 站点迁移来的手写静态站，同时发布到 GitHub Pages 与 Vercel（同一个 `dist/`）。
任何改动都按下面的顺序走，每一步都有验收标准，不达标不进入下一步，也不推送。

## 0. 环境

| 项 | 值 |
| --- | --- |
| Node | `F:\node\node.exe` v18.19.0（生成器是 CJS，本机够用；CI 用 Node 22） |
| npm | `& F:\node\node.exe 'F:\node\node_modules\npm\bin\npm-cli.js' …`（`.npmrc` 已锁 npmmirror） |
| 预览端口 | `http://127.0.0.1:4173`（`_tools\serve.cjs` 服务 `dist/`） |
| 代理（访问 GitHub 用） | `http://127.0.0.1:7897` |
| 凭证 | `E:\dsh-home\.credentials.yaml` 的 `GITHUB_MCP_PAT`（需 `workflow` scope） |

> pwsh 不能把 node 的输出接管道或重定向（会触发命名管道拒绝），一律裸调用；要落盘就让脚本自己写文件。
> 构建前必须先 `Get-Process node | Stop-Process -Force`，否则预览服务占着 `dist` 会报 `ENOTEMPTY` / `EPERM copyfile`。

## 1. 结构与设计

```
build.cjs            构建入口：读 src/posts/*.md → 写 dist/
site.json            站点身份：title/author/tagline/url/since/description
lib/text.cjs         文本工具（esc / dateShort / charCount / readingTime）
lib/markdown.cjs     markdown-it：anchor(h-<n>) / hljs fence / TOC / excerpt / 表格包裹 / 外链
lib/layout.cjs       页面骨架：head（preload 字体）/ 胶囊页头 / footer / 搜索 dialog / 脚本注入
lib/views.cjs        各页视图：home / post / archives / categories / tags / search / 404 …
src/posts/*.md       文章（frontmatter: title/date/permalink/categories/tags/summary）
src/assets/css       site.css（全部样式，末尾是一轮轮覆盖块）
src/assets/js        site.js（搜索、TOC、复制、音符、花瓣、头像点击、主题切换、评论区显隐）/ live2d.js（派蒙）
src/assets/img       头像与正文图
src/assets/fonts     hero-serif-{sc,en}.woff2（汉字/拉丁子集）
src/assets/intro     首屏开场视频 intro.mp4 + intro-poster.jpg
src/assets/live2dw   派蒙模型与运行时（39 个文件，6.75MB）
```

视觉方向：粉白二次元 + 局部玻璃材质。只有页头（`.site-header`）与搜索弹窗（`.search-panel`）用 `backdrop-filter`，其余是白卡片。
首页三段：满屏 hero（≥1200 垂直居中的左文案 + 右 440px 头像）→ 统计条 `.stats-strip` → 全部笔记 `.index`。
`categories` 的中文显示名在 `build.cjs` 的 `CATEGORY_META` 里维护，新增一级/二级主题时必须同步加。

### 深色模式 / 关于页 / 评论 / 分享封面

- 深色模式：site.json 的 displayTitle 决定浏览器标题（当前 Nino の日常記録）；<head> 内联脚本先按 localStorage['theme'] 或 prefers-color-scheme 给 <html> 加 data-theme="dark"，页头 [data-theme-toggle] 手动切换并写回 localStorage；配色全部在 site.css 的 html[data-theme="dark"] 块里，新增组件记得同步。
- 关于页：lib/views.cjs 的 boutView(data) + uild.cjs 里 /about/ 的路由；改文案只动这一个函数。
- 评论：giscus，lib/views.cjs 的 postView 末尾 .comments 段，参数写死 repo/category id（Announcements 分类）。**仓库需已安装 giscus GitHub App**，否则 iframe 一直停在“正在加载评论”；site.js 会把当前主题用 postMessage 同步给 iframe；评论区进入视口时派蒙自动淡出（.is-away）。
- 分享封面：src/assets/img/og-cover.jpg（1200×630），layout.cjs 里输出 og:image / 	witter:image / 	witter:card=summary_large_image。

### 首屏开场动画

- `lib/layout.cjs` 在 `<head>` 里用内联脚本判断：`matchMedia('(prefers-reduced-motion: reduce)')` 为真、或 `sessionStorage['intro-seen']` 已存在时直接跳过；否则给 `<html>` 加 `intro-first`。
- 页头前是 `.intro` 覆盖层：`<video id="intro-video" src="/assets/intro/intro.mp4" poster="/assets/intro/intro-poster.jpg" playsinline preload="none">` + 「点击进入」+「跳过」。
- `src/assets/js/site.js` 末尾的 IIFE：先尝试有声 `play()`，被浏览器拦下就显示 `点击进入`；`ended` / 点击跳过 / Esc / 12s 兜底都会 `finish()` → 给遮罩加 `.is-leaving`（0.78s 溶解）→ 820ms 后移除节点、解除 `intro-first`、写入 `sessionStorage['intro-seen']`。
- 视频必须 H.264 + AAC（源片常是 HEVC，Chrome 放不了），转码命令：
  `ffmpeg -i in.mp4 -c:v libx264 -profile:v high -crf 24 -preset slow -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart -vf "scale=trunc(iw/2)*2:trunc(ih/2)*2" src/assets/intro/intro.mp4`（ffmpeg 在 `_tools/node_modules/@ffmpeg-installer/win32-x64/ffmpeg.exe`）。
- `preload="none"` 是必须的：否则每个页面都会去拉视频，`qa` 会慢到翻倍。
- 测试时用新标签页；同一标签页只会播一次（`qa.cjs` 里已用 `evaluateOnNewDocument` 预写 `intro-seen` 跳过）。

## 2. 新增/修改文章

- 把 md 放进 `src/posts/`，frontmatter 照现有文章写：

```yaml
---
title: "标题"
date: 2025-05-03T10:00:00+08:00
permalink: "2025/05/03/Slug-Name"
categories: ["Data Analysis"]
tags: ["ClickHouse", "Path Analysis"]
summary: "一句话摘要，代码类文章不要直接截正文的开头数字"
---
```

- `permalink` 决定线上路径 `/2025/05/03/Slug-Name/`；`categories` 用英文原名（和 `CATEGORY_META` 的 key 对齐）。
- 正文图片放 `src/assets/img/<Slug>-N.<ext>`，md 里写 `/assets/img/<Slug>-N.<ext>`（jianshu 图实际是 webp，扩展名要写 `.webp`，否则静态托管会按 png 返回、浏览器解码失败）。

## 3. 旧站迁移链路（只在改动迁移逻辑时用）

1. 旧站 25 页 HTML 在 `_import\html\`，路径清单 `_import\old-tree.json`
2. `_import\import.cjs` 转 md（约定：段内换行用「行尾两空格」+ markdown-it `breaks:true`；跨行 `<strong>/<em>` 直接输出原始 HTML；`<table>` 保留并包 `.table-wrap`）
3. `_import\verify.cjs` → 期望 `25/25 posts verified OK`
4. `_tools\sync-posts.cjs` → 复制到 `src\posts\`
5. `_tools\check-dist.cjs` → 期望 `25/25 posts match original`（只覆盖迁移来的 25 篇；新增文章不在其内）

## 4. 构建

```powershell
Get-Process node | Stop-Process -Force      # 先停预览
& F:\node\node.exe build.cjs                # 期望 built 31 posts, 10 categories, 15 tags -> dist/
```

当前产物规模：323 个 HTML、403 个文件（含 sitemap、feed、search-index、旧 URL 跳转页、旧 `search.xml`）。站点现有 32 篇文章、10 个分类、21 个标签。

## 5. 三道产物校验

```powershell
& F:\node\node.exe _tools\check-dist.cjs     # 25/25 posts match original
& F:\node\node.exe _tools\check-links.cjs    # broken internal refs: 0
& F:\node\node.exe _tools\check-legacy.cjs   # 旧站页面 0 missing
```

任一不达标：回到转换链路查，不要手改 `dist/`。

## 6. 本地预览与视觉 QA

```powershell
& F:\node\node.exe _tools\serve.cjs          # 后台跑，服务 dist
& F:\node\node.exe _tools\gen-urls.cjs       # 重新生成 URL 清单（增删页面后必做）
& F:\node\node.exe _tools\qa.cjs             # 期望 problems: 0
```

- `gen-urls` 当前产出 322 条 URL，`qa` 逐条跑 1440/390 两种宽度，检查横向溢出、坏图、缺 h1、空链接、console 报错。
- 人工看：`/`、`/posts/`、`/categories/`、`/tags/`、`/search/`、任一新旧文章页、320 与 390 宽度。
- 深色模式要两种都看：系统深色首屏、页头按钮手动切换后搜索弹窗/文章页/评论区是否跟着变。

## 7. 提交与推送

```powershell
& F:\node\node.exe _tools\sync-repo.cjs      # 同步到 E:\ai\_deploy\repo（保留旧提交历史）

cd E:\ai\_deploy\repo
& F:\node\node.exe 'F:\node\node_modules\npm\bin\npm-cli.js' ci --no-fund --no-audit
& F:\node\node.exe build.cjs                  # 干净环境里再验一次构建
git add -A
git commit -m "…"
git -c http.proxy=http://127.0.0.1:7897 -c https.proxy=http://127.0.0.1:7897 `
    push "https://nino-laiqiu:<token>@github.com/nino-laiqiu/nino-laiqiu.github.io.git" main:main
```

- `sync-repo.cjs` 的 files 列表：`build.cjs / serve.cjs / site.json / package.json / package-lock.json / README.md / REFACTOR.md / .gitignore / .npmrc / vercel.json` 以及 `.github/ lib/ src/`。
- token 必须含 `workflow` scope；直连 github.com:443 与 127.0.0.1:7897 代理哪个通用哪个（2026-11 起直连可用、代理常关）；URL 用 `nino-laiqiu:<token>@`（`x-access-token:` 形式会认证失败）。
- **推送闸门：本地预览 + 全绿校验，且用户明确同意后才推。**

## 8. 发布与线上验证

- GitHub Pages：`.github/workflows/deploy.yml`（push main 触发，`npm ci` → `npm run build` → `upload-pages-artifact` → `deploy-pages`），Pages 必须是 `build_type=workflow`。
- Vercel：`vercel.json` 约定 `buildCommand=npm run build`、`outputDirectory=dist`、`framework=null`，由 GitHub push 自动触发。
- 两个域名都要验（正文与资源）：

```powershell
curl.exe -sS -x http://127.0.0.1:7897 -o NUL -w "%{http_code} %{size_download}\n" `
  https://nino-laiqiu.github.io/ `
  https://nino-laiqiu-github-io.vercel.app/ `
  https://nino-laiqiu.github.io/assets/css/site.css
```

两份首页 HTML 字节数应当一致（同源同产物）。

## 不变量（每次都必须成立）

1. `check-dist` 25/25：迁移来的 25 篇正文与旧站逐篇一致。
2. `check-links` 0 broken、`check-legacy` 0 missing：旧 URL 全部仍可达。
3. `qa` 0 problems：1440 与 390 双宽无溢出、无坏图、无 console 报错。
4. 站点身份：`site.json` 的 `author` 为 **nino**，品牌字 `tongyongtao`，tagline `Committed to the construction`。
5. 首页只保留：hero、统计条、全部笔记（分类/标签/最近更新/学习路径/关于 均已按需求移除）。

