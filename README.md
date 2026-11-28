# tongyongtao's Blog

一个关于大数据、分布式系统与编程语言的个人技术博客。

站点由一段手写的 Node 静态生成器构建：`build.cjs` 负责读取 `src/posts/*.md`，配合 `lib/` 下的 markdown、布局与视图模块，产出纯静态 HTML 到 `dist/`，再由 GitHub Actions 发布到 GitHub Pages。

## 结构

```
build.cjs              构建入口：读取文章、组织分类、写出全部页面
lib/
  text.cjs             文本工具（转义、字数、URL slug）
  markdown.cjs         markdown-it 配置、代码高亮、目录与摘要抽取
  layout.cjs           页面外壳：head、页头、页脚、主题初始化脚本
  views.cjs            各页面的视图函数
src/
  posts/*.md           文章（frontmatter: title / date / permalink / categories / tags / summary）
  assets/              CSS、前端脚本、图片、图标
  posts 中的图片引用     /assets/img/<slug>-N.png
site.json              站点元信息
serve.cjs              本地预览服务器（http://127.0.0.1:4173）
```

## 本地开发

```bash
npm install
npm run dev        # 构建并启动本地预览
npm run build      # 只构建到 dist/
```

## 部署

推送到 `main` 触发 `.github/workflows/deploy.yml`：安装依赖 → `npm run build` → 上传 `dist/` 作为 Pages 产物 → 部署。

## 内容说明

文章内容迁移自旧站（Hexo + NexT）的已发布页面，逐篇与原始 HTML 做过保真比对：正文文字、标题层级、代码块文本与语言、列表结构、图片数量均保持一致。旧站的文章、分类、标签、归档 URL 全部保留，分页类旧地址以跳转页兜底。
