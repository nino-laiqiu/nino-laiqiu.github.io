# 重构流程（标准步骤）

本站是从旧 Hexo 站点迁移来的手写静态站。任何改动都按下面的顺序走，每一步都有明确的验收标准，不达标不进入下一步，也不推送。

## 0. 环境

| 项 | 值 |
| --- | --- |
| Node | `F:\node\node.exe` v18.19.0（CJS 生成器，不依赖 ESM） |
| npm | `& F:\node\node.exe 'F:\node\node_modules\npm\bin\npm-cli.js' …`，必须加 `--registry=https://registry.npmmirror.com` |
| 预览端口 | `http://127.0.0.1:4173` |
| 代理（访问 GitHub 用） | `http://127.0.0.1:7897` |

> pwsh 不能把 node 的输出接管道或重定向（会触发命名管道拒绝），一律裸调用；需要落盘就让脚本自己写文件。

## 1. 素材：旧站快照

```powershell
& F:\node\node.exe _import\fetch.cjs      # 抓 25 篇文章 HTML -> _import\html\
```

- 产物：`_import\html\*.html`（25 篇）、`_import\old-tree.json`（旧站 308 条路径）。
- 验收：25 个 HTML，大小与 `_import\posts.json` 一致。

## 2. 转换：HTML → Markdown

```powershell
& F:\node\node.exe _import\import.cjs
```

- 产物：`_import\md\*.md`，frontmatter 含 `title/date/permalink/categories/tags/summary`。
- 保真约定：段落内换行转成「行尾两空格 + 换行」（配合 markdown-it `breaks:true` 渲染成 `<br>`）；`<strong>/<em>` 跨行时直接输出原始 HTML，绕开 CommonMark 的 flanking 规则；代码块语言与文本原样保留；`<table>` 保留 HTML 并包 `.table-wrap`。
- 验收：无异常退出，md 数量 25。

## 3. 逐篇保真校验（旧 HTML vs 新 Markdown）

```powershell
& F:\node\node.exe _import\verify.cjs    # 期望 25/25 posts verified OK
```

比较项：代码块文本与语言、标题序列、纯文本（剔除行号）、`li` 数量与嵌套、图片数。

## 4. 同步到站点源目录

```powershell
& F:\node\node.exe _tools\sync-posts.cjs
```

- 把 md 复制到 `src\posts\`，并把 `/posts/<slug>/img-1` 重写为 `/assets/img/<slug>-1.png`。
- 验收：`src\posts` 25 个 md。

## 5. 构建

```powershell
& F:\node\node.exe build.cjs    # 期望：built 25 posts, 8 categories, 7 tags -> dist/
```

产物 `dist/`：173 个 HTML、187 个文件（含 sitemap、feed、search-index、旧 URL 跳转页、旧 `search.xml`）。

## 6. 三道产物校验

```powershell
& F:\node\node.exe _tools\check-dist.cjs     # 期望 DIST CHECK: 25/25 posts match original
& F:\node\node.exe _tools\check-links.cjs    # 期望 broken internal refs: 0
& F:\node\node.exe _tools\check-legacy.cjs   # 期望旧站 64 个页面 0 missing
```

任一不达标：回到第 1–2 步查转换，不要改 `dist`。

## 7. 本地预览与视觉 QA

```powershell
& F:\node\node.exe _tools\serve.cjs          # 后台跑，服务 dist
& F:\node\node.exe _tools\qa.cjs             # 期望 problems: 0
```

- 人工看：`/`、`/posts/`、`/categories/`、`/tags/`、`/path/`、`/about/`、`/search/`、任一文章页、深色模式、手机宽度。
- `qa.cjs` 覆盖 173 个 URL × 1440/390 两种宽度，检查横向溢出、坏图、缺 h1、空链接、console 报错。
- 注意：预览服务器占着 `dist` 的句柄时构建会退化为就地覆盖；大改前先停服务再构建。

## 8. 提交与推送

```powershell
# 工作区改动同步到部署仓库（E:\ai\_deploy\repo 保留 52 条旧历史）
& F:\node\node.exe _tools\sync-repo.cjs

cd E:\ai\_deploy\repo
git add -A
git commit -m "…"
git -c http.proxy=http://127.0.0.1:7897 -c https.proxy=http://127.0.0.1:7897 `
    push "https://nino-laiqiu:<token>@github.com/nino-laiqiu/nino-laiqiu.github.io.git" main
```

- token 必须含 `workflow` scope（否则添加/更新 `.github/workflows/deploy.yml` 会被拒）。
- 直连 github.com:443 超时，必须走代理；URL 里用 `nino-laiqiu:<token>@`，`x-access-token:` 形式会认证失败。
- **推送闸门：本地预览确认无误后才推。**

## 9. 发布与线上验证

- Actions：`.github/workflows/deploy.yml`（push main 触发，`npm ci` → `npm run build` → `upload-pages-artifact` → `deploy-pages`）。
- Pages 必须为 `build_type=workflow`（`PUT /repos/{o}/{r}/pages`，body 只有 `{"build_type":"workflow"}`）。
- 验收：

```powershell
curl.exe -sS -o NUL -w "%{http_code} %{url_effective}\n" --proxy http://127.0.0.1:7897 `
  https://nino-laiqiu.github.io/ `
  https://nino-laiqiu.github.io/2020/12/10/Data-System-Warehouse/ `
  https://nino-laiqiu.github.io/feed.xml
```

选中几页用无头浏览器加载，确认失败请求 0、标题与正文正确。

## 不变量（每次都必须成立）

1. `verify` 25/25、`check-dist` 25/25：正文与旧站逐篇一致。
2. `check-links` 0 broken、`check-legacy` 0 missing：旧 URL 全部仍可达（文章路径、分类/标签、归档、分页、`/search.xml`、`/guestbook/`）。
3. `qa` 0 problems：1440 与 390 双宽无溢出、无坏图、无 console 报错。
4. 站点身份：`site.json` 的 `author` 为 **童勇涛**，品牌字 `tongyongtao`，tagline `Committed to the construction`。
