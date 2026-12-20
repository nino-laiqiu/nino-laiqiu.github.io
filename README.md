# Nino の日常記録

一个关于大数据、分布式系统与编程语言的个人技术博客。

- 线上站点：<https://nino-laiqiu.github.io/>
- 仓库地址：<https://github.com/nino-laiqiu/nino-laiqiu.github.io>
- 部署状态：[![Build and deploy](https://github.com/nino-laiqiu/nino-laiqiu.github.io/actions/workflows/deploy.yml/badge.svg)](https://github.com/nino-laiqiu/nino-laiqiu.github.io/actions/workflows/deploy.yml)

站点由一段手写的 Node 静态生成器构建：`build.cjs` 读取 `src/posts/*.md`，配合 `lib/` 下的 markdown、布局与视图模块，产出纯静态 HTML 到 `dist/`，由 GitHub Actions 发布到 GitHub Pages，并同步部署到 Vercel。

## 功能

- 32 篇文章 / 10 个分类 / 21 个标签；旧站的文章、分类、标签、归档 URL 全部保留
- 首页：满屏 hero 与头像、统计条（含访客计数）、三段式文章区（精选 4 卡 · 近期文章 · 早期笔记折叠）
- 主题与阅读：默认深色，页头手动切换并持久化到 localStorage；关于页；文章页桌面 TOC / 移动端折叠目录、阅读进度条、代码复制、阅读时长
- 全站搜索：构建期索引 `search-index.json` + 前端打分，弹窗与 `/search/` 页共用，支持主题筛选 chip 与 `?theme=` URL 同步
- 文章页：系列盒子（series）、相关文章推荐（3 篇）、giscus 评论
- 动效与彩蛋：首屏开场视频（每会话一次，可跳过）、点击烟花、Live2D 派蒙（延迟加载）、背景音乐（播放时头像旋转）、头像点击特效
- 站点输出：404 页、OG 分享封面、`sitemap.xml` / `feed.xml` / `robots.txt`，以及兼容旧站的 `search.xml`

## 结构

```
build.cjs                构建入口：读取文章、组织分类、写出全部页面
serve.cjs                本地预览服务器（http://127.0.0.1:4173，可用 PORT 环境变量修改）
site.json                站点元信息（title / displayTitle / author / tagline / url / since）
package.json             依赖与 npm scripts（build / serve / dev）
vercel.json              Vercel 构建配置（buildCommand=npm run build，outputDirectory=dist）
.npmrc                   npm 镜像配置（npmmirror）
lib/
  text.cjs               文本工具（转义、字数、URL slug、阅读时长）
  markdown.cjs           markdown-it 配置、代码高亮、目录与摘要抽取
  layout.cjs             页面外壳：head、页头、页脚、搜索弹窗、主题与开场脚本
  views.cjs              各页面视图（首页 / 文章 / 归档 / 分类 / 标签 / 搜索 / 关于 / 404）
src/
  posts/*.md             文章
  assets/
    css/site.css         全部样式
    js/site.js           交互（搜索与主题筛选、TOC、复制、进度条、烟花、音乐、头像点击、主题切换）
    js/live2d-loader.js  Live2D 派蒙延迟加载入口
    js/live2d.js         派蒙渲染（pixi + Cubism 4）
    img/                 头像、正文图、og-cover.jpg（分享封面）
    fonts/               自托管字体 woff2
    music/               背景音乐
    intro/               首屏开场视频 intro.mp4 + poster
    live2dw/             派蒙模型与运行时
.github/workflows/deploy.yml  GitHub Pages 构建与发布
REFACTOR.md              开发与发布流程笔记
```

## 本地开发

Node 18+（CI 使用 Node 22）。

```bash
npm install
npm run dev        # 构建并启动本地预览（http://127.0.0.1:4173）
npm run build      # 只构建到 dist/
npm run serve      # 只启动预览
```

`dist/` 是构建产物，已在 `.gitignore` 中忽略。

## 写文章

在 `src/posts/` 新增 Markdown 文件，frontmatter 示例：

```yaml
---
title: "文章标题"
date: 2025-05-03T10:00:00+08:00
permalink: "2025/05/03/Slug-Name"
categories: ["Data Analysis"]
tags: ["ClickHouse"]
summary: "一句话摘要"
featured: true        # 可选：进入首页精选
series: "系列名"       # 可选：系列盒子
series_no: 1          # 可选：系列序号（snake_case）
---
```

- `permalink` 决定文章路径，例如 `/2025/05/03/Slug-Name/`
- `categories` 使用英文原名，需与 `build.cjs` 中 `CATEGORY_META` 的键对齐
- 正文图片放 `src/assets/img/`，文中按 `/assets/img/<文件名>` 引用
- 新增或调整分类时，同步维护 `build.cjs` 里的 `CATEGORY_META`（中文名、英文名、简介）

## 构建产物

`npm run build` 正常结束时输出：

```
built 32 posts, 10 categories, 21 tags -> dist/
```

当前产物规模：323 个 HTML、405 个文件（含 `assets/`），包括首页、文章页、分类 / 标签 / 归档 / 搜索 / 关于 / 404 页面、旧 URL 跳转页，以及 `search-index.json`、`feed.xml`、`sitemap.xml`、`robots.txt`、`search.xml`。

## 部署

推送到 `main` 触发 `.github/workflows/deploy.yml`（也支持手动 `workflow_dispatch`）：`npm ci --omit=dev` → `npm run build` → 上传 `dist/` 作为 Pages 产物 → 部署。Vercel 由同一 GitHub push 自动构建部署（`vercel.json`：`buildCommand=npm run build`、`outputDirectory=dist`、`framework=null`）。

## 内容说明

文章内容迁移自旧站（Hexo + NexT）的已发布页面，逐篇与原始 HTML 做过保真比对：正文文字、标题层级、代码块文本与语言、列表结构、图片数量均保持一致。旧站的文章、分类、标签、归档 URL 全部保留，分页类旧地址以跳转页兜底。
