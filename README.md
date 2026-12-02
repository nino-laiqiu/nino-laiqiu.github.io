# Nino の日常記録

一个关于大数据、分布式系统与编程语言的个人技术博客。

站点由一段手写的 Node 静态生成器构建：`build.cjs` 读取 `src/posts/*.md`，配合 `lib/` 下的 markdown、布局与视图模块，产出纯静态 HTML 到 `dist/`，由 GitHub Actions 发布到 GitHub Pages，并同步部署到 Vercel。

## 功能

- 32 篇文章 / 10 个分类 / 21 个标签；旧站的文章、分类、标签、归档 URL 全部保留
- 首页三段式：精选卡片（featured）· 近期文章 · 早期笔记（折叠）
- 深色模式（默认深色，页头手动切换，localStorage 持久化）
- 全站搜索（构建期索引 + 前端打分，支持主题筛选 chip，URL 同步 `?theme=`）
- 文章页：TOC、阅读时长、系列（series）、相关文章推荐、giscus 评论
- 首屏开场动画、点击烟花、Live2D 派蒙（延迟加载）、背景音乐（播放时头像旋转）
- 访客计数（busuanzi）、OG 分享封面、sitemap / feed.xml / robots.txt

## 结构

```
build.cjs              构建入口：读取文章、组织分类、写出全部页面
serve.cjs              本地预览服务器（http://127.0.0.1:4173）
site.json              站点元信息（title / displayTitle / author / tagline / url）
lib/
  text.cjs             文本工具（转义、字数、URL slug、阅读时长）
  markdown.cjs         markdown-it 配置、代码高亮、目录与摘要抽取
  layout.cjs           页面外壳：head、页头、页脚、搜索弹窗、脚本注入
  views.cjs            各页面的视图函数
src/
  posts/*.md           文章（frontmatter: title / date / permalink / categories / tags / summary，可选 featured / series / series_no）
  assets/
    css/site.css       全部样式
    js/site.js         交互（搜索与主题筛选、TOC、烟花、音乐、头像点击、主题切换…）
    js/live2d-loader.js Live2D 派蒙延迟加载入口
    js/live2d.js       派蒙渲染（pixi + Cubism 4）
    img/               头像、正文图、og-cover.jpg（分享封面）
    fonts/             自托管字体 woff2
    music/             背景音乐
    intro/             首屏开场视频 intro.mp4 + poster
    live2dw/           派蒙模型与运行时
_tools/                 校验与发布工具（check-dist / check-links / gen-urls / qa / quick-qa / sync-repo …）
.github/workflows/      deploy.yml（GitHub Pages 发布）
```

## 本地开发

```bash
npm install
npm run dev        # 构建并启动本地预览（http://127.0.0.1:4173）
npm run build      # 只构建到 dist/
npm run serve      # 只启动预览
```

## 校验

```bash
node _tools/check-dist.cjs    # 迁移的 25 篇与旧站逐篇一致（期望 25/25）
node _tools/check-links.cjs   # 站内链接 0 broken
node _tools/gen-urls.cjs      # 重新生成 URL 清单（增删页面后必做）
node _tools/qa.cjs            # 全量 QA（322 URL × 1440/390 双宽，期望 problems: 0）
node _tools/quick-qa.cjs      # 快速 QA（默认 8 个改动相关页，单宽度约 9s；--mobile 切 390）
```

## 部署

推送到 `main` 触发 `.github/workflows/deploy.yml`：`npm ci --omit=dev` → `npm run build` → 上传 `dist/` 作为 Pages 产物 → 部署。Vercel 由同一 GitHub push 自动构建部署（`vercel.json`：`buildCommand=npm run build`、`outputDirectory=dist`、`framework=null`）。

## 内容说明

文章内容迁移自旧站（Hexo + NexT）的已发布页面，逐篇与原始 HTML 做过保真比对：正文文字、标题层级、代码块文本与语言、列表结构、图片数量均保持一致。旧站的文章、分类、标签、归档 URL 全部保留，分页类旧地址以跳转页兜底。