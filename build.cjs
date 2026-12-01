'use strict';

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const { renderMarkdown } = require('./lib/markdown.cjs');
const { layout } = require('./lib/layout.cjs');
const V = require('./lib/views.cjs');
const T = require('./lib/text.cjs');

const ROOT = __dirname;
const SRC = path.join(ROOT, 'src');
const DIST = path.join(ROOT, 'dist');
const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.json'), 'utf8'));

// 主题信息：key 为 frontmatter 里的分类路径；path 为旧站 URL 片段
const CATEGORY_META = {
  'Computer engineering': {
    zh: '计算机基础',
    en: 'Computer Engineering',
    desc: '操作系统、计算机网络与分布式理论，把底层原理讲清楚。',
  },
  'Computer engineering/Arithmetic': {
    zh: '算法与数据结构',
    en: 'Algorithms & Data Structures',
    desc: '队列、排序与动态规划，用代码把算法写一遍。',
  },
  'Programming Language': {
    zh: '编程语言',
    en: 'Programming Language',
    desc: 'Java 与 Scala：集合框架、设计模式与语言特性。',
  },
  'The Hadoop Ecosystem': {
    zh: '大数据生态',
    en: 'The Hadoop Ecosystem',
    desc: 'Hadoop、Hive、HBase、Spark、Flink 的原理、API 与调优实践。',
  },
  'The Hadoop Ecosystem/Learning Spark': {
    zh: 'Spark 学习',
    en: 'Learning Spark',
    desc: 'Spark 的算子、运行流程、性能优化与 Streaming 实战。',
  },
  'The Hadoop Ecosystem/Learning Flink': {
    zh: 'Flink 学习',
    en: 'Learning Flink',
    desc: '流处理基础与 Flink 的架构模型。',
  },
  'Project practice results': {
    zh: '项目实践',
    en: 'Project Practice',
    desc: '数仓建模与数据驱动决策，从需求到落地。',
  },
  'Project practice results/Data Warehouse System': {
    zh: '数仓系统',
    en: 'Data Warehouse System',
    desc: '离线数仓的数据接入、分层建模与指标口径。',
  },
  'Data Analysis': {
    zh: '数据分析',
    en: 'Data Analysis',
    desc: '在 ClickHouse 上做用户行为分析：漏斗、留存与路径。',
  },
  'Data Analysis/SQL': {
    zh: 'SQL',
    en: 'SQL',
    desc: 'SQL 速查、练习题，以及数仓里的报表实现。',
  },
};

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function write(rel, content) {
  const file = path.join(DIST, rel);
  ensureDir(path.dirname(file));
  fs.writeFileSync(file, content);
}

function readPosts() {
  const dir = path.join(SRC, 'posts');
  const files = fs.readdirSync(dir).filter((f) => f.endsWith('.md'));
  const posts = [];
  for (const file of files) {
    const raw = fs.readFileSync(path.join(dir, file), 'utf8');
    const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
    if (!m) throw new Error('缺少 frontmatter: ' + file);
    const fm = yaml.load(m[1]) || {};
    const body = raw.slice(m[0].length);
    const rendered = renderMarkdown(body);
    const text = T.stripTags(rendered.html);
    const proseText = T.stripTags(rendered.html.replace(/<figure class="code">[\s\S]*?<\/figure>/g, ' '));
    const count = T.charCount(T.stripTagsAll(rendered.html));
    const cats = Array.isArray(fm.categories) ? fm.categories : fm.categories ? [fm.categories] : [];
    const tags = Array.isArray(fm.tags) ? fm.tags : fm.tags ? [fm.tags] : [];
    const categoryKey = cats.join('/');
    const date = fm.date instanceof Date ? fm.date : new Date(fm.date);
    const permalink = String(fm.permalink || '').replace(/^\/+|\/+$/g, '');
    const rawSummary = String(fm.summary || '').replace(/\s+/g, ' ').trim();
    const excerpt = String(rendered.excerpt || '').replace(/\s+/g, ' ').trim();
    const looksCodey = (s) => !s || s.length < 12 || /^\d[\d\s]{7,}/.test(s) || /\d{7,}/.test(s);
    const stripDigitRuns = (s) =>
      s
        .replace(/\d[\d\s]{8,}/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    let summary = looksCodey(rawSummary) && excerpt ? excerpt.slice(0, 140) : rawSummary;
    summary = stripDigitRuns(summary);
    if (summary.length < 12) summary = '';
    posts.push({
      file,
      title: String(fm.title || file.replace(/\.md$/, '')),
      date,
      dateISO: date.toISOString(),
      dateShort: T.dateShort(date),
      year: T.yearOf(date),
      permalink,
      url: '/' + permalink + '/',
      categories: cats,
      categoryKey,
      categoryPath: cats.map(T.legacySlug).join('/'),
      themeName: cats[0] || '',
      themeZh: (CATEGORY_META[cats[0]] || {}).zh || cats[0] || '',
      tags,
      summary,
      html: rendered.html,
      toc: rendered.toc,
      text,
      proseText,
      count,
      minutes: T.readingMinutes(count),
      series: fm.series ? String(fm.series) : '',
      seriesNo: Number(fm.series_no ?? fm.seriesNo) || 0,
      featured: fm.featured === true,
      neighbors: {},
    });
  }
  posts.sort((a, b) => b.date - a.date);
  return posts;
}

function buildCategoryTree(posts) {
  const tops = [];
  const index = new Map();

  const ensure = (key) => {
    if (index.has(key)) return index.get(key);
    const parts = key.split('/');
    const meta = CATEGORY_META[key] || {};
    const node = {
      key,
      name: parts[parts.length - 1],
      path: parts.map(T.legacySlug).join('/'),
      zh: meta.zh || parts[parts.length - 1],
      en: meta.en || parts[parts.length - 1],
      desc: meta.desc || '',
      posts: [],
      children: [],
      parent: null,
    };
    index.set(key, node);
    if (parts.length === 1) {
      tops.push(node);
    } else {
      const parentKey = parts.slice(0, -1).join('/');
      const parent = ensure(parentKey);
      node.parent = parent;
      node.parentPath = parent.path;
      node.parentZh = parent.zh;
      parent.children.push(node);
    }
    return node;
  };

  for (const post of posts) {
    if (!post.categoryKey) continue;
    const node = ensure(post.categoryKey);
    node.posts.push(post);
  }
  // 父主题的文章数包含子主题
  for (const top of tops) {
    const childPosts = top.children.flatMap((c) => c.posts);
    top.allPosts = top.posts.concat(childPosts).sort((a, b) => b.date - a.date);
  }
  return { tops, index };
}

function buildTags(posts) {
  const map = new Map();
  for (const post of posts) {
    for (const tag of post.tags) {
      if (!map.has(tag)) map.set(tag, { name: tag, slug: T.legacySlug(tag), posts: [] });
      map.get(tag).posts.push(post);
    }
  }
  return [...map.values()].sort((a, b) => b.posts.length - a.posts.length || a.name.localeCompare(b.name));
}

function linkNeighbors(posts) {
  const asc = posts.slice().sort((a, b) => a.date - b.date);
  asc.forEach((post, i) => {
    post.neighbors.prev = asc[i - 1] || null;
    post.neighbors.next = asc[i + 1] || null;
  });
}

// 相关文章：标签按稀有度加权（idf），再叠加同主题/同细分分类的加成
function computeRelated(posts) {
  const N = posts.length;
  const df = new Map();
  for (const p of posts) {
    for (const t of new Set(p.tags)) df.set(t, (df.get(t) || 0) + 1);
  }
  const idf = (t) => Math.log((N + 1) / ((df.get(t) || 0) + 1)) + 1;
  const themeOf = (p) => String(p.categoryKey || '').split('/')[0];

  for (const p of posts) {
    const scored = posts
      .filter((q) => q !== p)
      .map((q) => {
        let score = 0;
        const seen = new Set();
        for (const t of p.tags) {
          if (!seen.has(t) && q.tags.includes(t)) {
            seen.add(t);
            score += idf(t);
          }
        }
        if (themeOf(p) && themeOf(q) === themeOf(p)) score += 2.4;
        if (p.categoryKey && q.categoryKey === p.categoryKey) score += 1.2;
        return { post: q, score };
      })
      .sort((a, b) => b.score - a.score || (a.post.date < b.post.date ? 1 : -1));
    p.related = scored.slice(0, 3).map((s) => s.post);
  }
}

function copyAssets() {
  const from = path.join(SRC, 'assets');
  const to = path.join(DIST, 'assets');
  ensureDir(to);
  const walk = (dir, out) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const srcPath = path.join(dir, entry.name);
      const outPath = path.join(out, entry.name);
      if (entry.isDirectory()) {
        ensureDir(outPath);
        walk(srcPath, outPath);
      } else {
        fs.copyFileSync(srcPath, outPath);
      }
    }
  };
  walk(from, to);
}

function copyFonts() {
  const pairs = [
    ['node_modules/@fontsource/archivo/files/archivo-latin-400-normal.woff2', 'archivo-latin-400-normal.woff2'],
    ['node_modules/@fontsource/archivo/files/archivo-latin-600-normal.woff2', 'archivo-latin-600-normal.woff2'],
    ['node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2', 'jetbrains-mono-latin-400-normal.woff2'],
    ['node_modules/@fontsource/jetbrains-mono/files/jetbrains-mono-latin-500-normal.woff2', 'jetbrains-mono-latin-500-normal.woff2'],
    ['node_modules/@fontsource/baloo-2/files/baloo-2-latin-600-normal.woff2', 'baloo-2-latin-600-normal.woff2'],
    ['node_modules/@fontsource/baloo-2/files/baloo-2-latin-700-normal.woff2', 'baloo-2-latin-700-normal.woff2'],
  ];
  const dir = path.join(DIST, 'assets/fonts');
  ensureDir(dir);
  for (const [src, name] of pairs) {
    fs.copyFileSync(path.join(ROOT, src), path.join(dir, name));
  }
}

function writeRedirect(from, to) {
  const target = site.url + to;
  const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>页面已迁移 · ${T.esc(site.title)}</title>
<meta name="robots" content="noindex">
<link rel="canonical" href="${target}">
<meta http-equiv="refresh" content="0; url=${to}">
<style>
  html { background: #ffffff; color: #0d1116; }
  
  body { margin: 0; min-height: 100vh; display: flex; align-items: center; justify-content: center;
         font: 15px/1.7 -apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif; }
  a { color: #1f45d8; }
</style>
</head>
<body>
<p>这个地址已经搬到 <a href="${to}">${to}</a>，正在跳转…</p>
<script>location.replace(${JSON.stringify(to)});</script>
</body>
</html>
`;
  write(path.join(from, 'index.html'), html);
}

function legacySearchXml(posts) {
  const entry = (p) =>
    `  <entry>
    <title>${T.esc(p.title)}</title>
    <url>${site.url}${p.url}</url>
    <content type="html">${T.esc(p.summary || T.excerpt(p.text, 180))}</content>
    ${p.categories.map((c) => `<category>${T.esc(c)}</category>`).join('')}
    ${p.tags.map((t) => `<tag>${T.esc(t)}</tag>`).join('')}
  </entry>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<search>
${posts.map(entry).join('\n')}
</search>
`;
}

function rss(posts) {
  const items = posts
    .slice(0, 20)
    .map(
      (p) => `    <item>
      <title>${T.esc(p.title)}</title>
      <link>${site.url}${p.url}</link>
      <guid isPermaLink="true">${site.url}${p.url}</guid>
      <pubDate>${p.date.toUTCString()}</pubDate>
      <description>${T.esc(p.summary || T.excerpt(p.text, 160))}</description>
      ${p.categories.map((c) => `<category>${T.esc(c)}</category>`).join('\n      ')}
    </item>`
    )
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${T.esc(site.title)}</title>
    <link>${site.url}/</link>
    <description>${T.esc(site.description)}</description>
    <language>zh-CN</language>
    <atom:link href="${site.url}/feed.xml" rel="self" type="application/rss+xml"/>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>`;
}

function sitemap(routes) {
  const urls = routes
    .map((r) => `  <url><loc>${site.url}${r.loc}</loc>${r.lastmod ? `<lastmod>${r.lastmod}</lastmod>` : ''}</url>`)
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>`;
}

function searchIndex(posts) {
  return JSON.stringify(
    posts.map((p) => ({
      t: p.title,
      u: p.url,
      d: p.dateShort,
      c: p.themeZh,
      g: p.tags,
      s: p.summary || T.excerpt(p.proseText, 140),
      x: T.excerpt(p.proseText, 400),
    }))
  );
}

function main() {
  try {
    fs.rmSync(DIST, { recursive: true, force: true, maxRetries: 10, retryDelay: 150 });
  } catch (e) {
    // 预览服务器占着文件句柄时 Windows 会拒绝删除；退化为就地覆盖
    console.warn('warn: 无法清空 dist（' + e.code + '），改为就地覆盖');
  }
  ensureDir(DIST);

  const posts = readPosts();
  linkNeighbors(posts);
  computeRelated(posts);
  const { tops, index } = buildCategoryTree(posts);
  const tags = buildTags(posts);
  const data = { site, posts, categories: tops, tags };

  const routes = [];

  // 首页
  write('index.html', layout({
    site,
    title: '',
    description: site.description,
    canonical: site.url + '/',
    body: V.homeView(data),
    active: '',
  }));
  routes.push({ loc: '/' });

  // 文章
  for (const post of posts) {
    write(path.join(post.permalink, 'index.html'), layout({
      site,
      title: post.title,
      description: post.summary || T.excerpt(post.text, 140),
      canonical: site.url + post.url,
      ogType: 'article',
      body: V.postView(data, post),
      active: 'posts',
      bodyClass: 'is-post',
      extraHead: `<meta property="article:published_time" content="${post.dateISO}">`,
    }));
    routes.push({ loc: post.url, lastmod: post.dateISO.slice(0, 10) });
  }

  // 全部文章 / 归档别名
  const allList = V.listView(data, {
    title: '全部文章',
    comment: `从 ${Math.min(...posts.map((p) => p.year))} 年到 ${Math.max(...posts.map((p) => p.year))} 年，一共 ${posts.length} 篇。`,
    eyebrow: 'Archive',
    posts,
  });
  for (const target of ['posts', 'archives']) {
    write(path.join(target, 'index.html'), layout({
      site,
      title: target === 'posts' ? '全部文章' : '归档',
      description: `${site.title} 的全部文章归档，共 ${posts.length} 篇。`,
      canonical: site.url + '/' + target + '/',
      body: allList,
      active: 'posts',
    }));
    routes.push({ loc: '/' + target + '/' });
  }

  // 年 / 月归档：保留旧站 /archives/YYYY/ 与 /archives/YYYY/MM/ 路径
  const months = new Map();
  for (const post of posts) {
    const ym = post.dateISO.slice(0, 7);
    if (!months.has(ym)) months.set(ym, []);
    months.get(ym).push(post);
  }
  const years = [...new Set(posts.map((p) => p.year))].sort();
  for (const y of years) {
    const list = posts.filter((p) => p.year === y);
    write(path.join('archives', String(y), 'index.html'), layout({
      site,
      title: `${y} 年`,
      description: `${y} 年的 ${list.length} 篇文章。`,
      canonical: site.url + `/archives/${y}/`,
      body: V.listView(data, {
        title: `${y} 年`,
        comment: `这一年写了 ${list.length} 篇。`,
        eyebrow: 'Archive',
        flat: true,
        posts: list,
      }),
      active: 'posts',
    }));
    routes.push({ loc: `/archives/${y}/` });
  }
  for (const [ym, list] of [...months.entries()].sort()) {
    const [y, m] = ym.split('-');
    write(path.join('archives', y, m, 'index.html'), layout({
      site,
      title: `${y} 年 ${Number(m)} 月`,
      description: `${y} 年 ${Number(m)} 月的 ${list.length} 篇文章。`,
      canonical: site.url + `/archives/${y}/${m}/`,
      body: V.listView(data, {
        title: `${y} 年 ${Number(m)} 月`,
        comment: `这个月写了 ${list.length} 篇。`,
        eyebrow: 'Archive',
        flat: true,
        posts: list,
      }),
      active: 'posts',
    }));
    routes.push({ loc: `/archives/${y}/${m}/` });
  }

  // 旧站分页与杂项路径：落地到新结构
  const redirects = [
    ['page', '/'], ['page/2', '/'], ['page/3', '/'],
    ['archives/page', '/archives/'], ['archives/page/2', '/archives/'], ['archives/page/3', '/archives/'],
    ['guestbook', '/'],
  ];
  for (const y of years) {
    redirects.push([`archives/${y}/page`, `/archives/${y}/`]);
    for (let n = 2; n <= 4; n++) redirects.push([`archives/${y}/page/${n}`, `/archives/${y}/`]);
  }
  for (const [ym] of months) {
    const [y, m] = ym.split('-');
    for (let n = 2; n <= 4; n++) redirects.push([`archives/${y}/${m}/page/${n}`, `/archives/${y}/${m}/`]);
  }
  for (const cat of index.values()) {
    for (let n = 2; n <= 6; n++) redirects.push([`categories/${cat.path}/page/${n}`, `/categories/${cat.path}/`]);
  }
  for (const tag of tags) {
    for (let n = 2; n <= 6; n++) redirects.push([`tags/${tag.slug}/page/${n}`, `/tags/${tag.slug}/`]);
  }
  // 三篇 SQL 拆分稿曾短暂上线，合订后统一跳回合集
  for (const slug of ['SQL-Basics-Cookbook', 'SQL-Practice', 'SQL-Warehouse-Report']) {
    redirects.push([`2024/01/01/${slug}`, '/2024/01/01/SQL-Notes/']);
  }
  for (const [from, to] of redirects) writeRedirect(from, to);

  // 旧站 search.xml（Hexo 本地搜索格式）
  write('search.xml', legacySearchXml(posts));

  // 主题总览
  write('categories/index.html', layout({
    site,
    title: '主题',
    description: '按知识领域浏览全部文章。',
    canonical: site.url + '/categories/',
    body: V.categoriesView(data),
    active: 'themes',
  }));
  routes.push({ loc: '/categories/' });

  for (const cat of index.values()) {
    const list = cat.parent ? cat.posts : cat.allPosts;
    write(path.join('categories', cat.path, 'index.html'), layout({
      site,
      title: cat.zh,
      description: cat.desc,
      canonical: site.url + '/categories/' + cat.path + '/',
      body: V.categoryView(data, { ...cat, posts: list }),
      active: 'themes',
      bodyClass: 'is-theme',
    }));
    routes.push({ loc: '/categories/' + cat.path + '/' });
  }

  // 标签
  write('tags/index.html', layout({
    site,
    title: '标签',
    description: '按标签浏览文章。',
    canonical: site.url + '/tags/',
    body: V.tagsView({ site, tags }),
    active: '',
  }));
  routes.push({ loc: '/tags/' });

  for (const tag of tags) {
    write(path.join('tags', tag.slug, 'index.html'), layout({
      site,
      title: tag.name,
      description: `标签 ${tag.name} 下的文章。`,
      canonical: site.url + '/tags/' + tag.slug + '/',
      body: V.tagView(data, tag),
      active: '',
    }));
    routes.push({ loc: '/tags/' + tag.slug + '/' });
  }

  // 关于
  write('about/index.html', layout({
    site,
    title: '关于',
    description: '关于 ' + site.author + '：数据工程方向的开发者，这里记录数据仓库、实时计算与工程实践。',
    canonical: site.url + '/about/',
    body: V.aboutView(data),
    active: 'about',
  }));
  routes.push({ loc: '/about/' });

  // 搜索

  write('search/index.html', layout({
    site,
    title: '搜索',
    description: '站内搜索。',
    canonical: site.url + '/search/',
    body: V.searchView(),
    active: '',
  }));
  routes.push({ loc: '/search/' });

  // 404
  write('404.html', layout({
    site,
    title: '页面不存在',
    description: '页面不存在',
    body: V.notFoundView(),
  }));

  // 索引与订阅
  write('search-index.json', searchIndex(posts));
  write('feed.xml', rss(posts));
  write('sitemap.xml', sitemap(routes));
  write('robots.txt', `User-agent: *\nAllow: /\nSitemap: ${site.url}/sitemap.xml\n`);

  copyAssets();
  copyFonts();

  console.log(`built ${posts.length} posts, ${index.size} categories, ${tags.length} tags -> dist/`);
}

main();


