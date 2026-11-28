'use strict';

const { esc, dateHuman, legacySlug, excerpt } = require('./text.cjs');
const { ICONS } = require('./layout.cjs');

const fmtCount = (n) => new Intl.NumberFormat('en-US').format(n);

function tagChips(tags, opts = {}) {
  if (!tags || !tags.length) return '';
  const cls = opts.small ? 'tag-list tag-list--sm' : 'tag-list';
  return `<ul class="${cls}">${tags
    .map((t) => `<li><a href="/tags/${legacySlug(t)}/">${esc(t)}</a></li>`)
    .join('')}</ul>`;
}

function postRow(post) {
  const theme = post.themeZh;
  return `
  <article class="post-row">
    <div class="post-row-date"><time datetime="${post.dateISO}">${post.dateShort}</time></div>
    <div class="post-row-main">
      <h3 class="post-row-title"><a href="${post.url}">${esc(post.title)}</a></h3>
      <p class="post-row-summary">${esc(excerpt(post.summary || post.text, 96))}</p>
      <div class="post-row-meta">
        ${theme ? `<a class="theme-chip" href="/categories/${post.categoryPath}/">${esc(theme)}</a>` : ''}
        <span class="dot">·</span>
        <span>${fmtCount(post.count)} 字</span>
      </div>
    </div>
    <div class="post-row-aside">${tagChips(post.tags, { small: true })}</div>
  </article>`;
}

function postRows(posts) {
  return `<div class="post-rows">${posts.map(postRow).join('')}</div>`;
}

function yearGroups(posts) {
  const map = new Map();
  for (const p of posts) {
    if (!map.has(p.year)) map.set(p.year, []);
    map.get(p.year).push(p);
  }
  return [...map.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(
      ([year, list]) => `
    <section class="year-group">
      <header class="year-head"><h2>${year}</h2><span>${list.length} 篇</span></header>
      <div class="post-rows">${list.map(postRow).join('')}</div>
    </section>`
    )
    .join('');
}

function themeCard(cat, index) {
  return `
  <a class="theme-card" href="/categories/${cat.path}/">
    <span class="theme-index">${String(index).padStart(2, '0')}</span>
    <span class="theme-body">
      <span class="theme-name">${esc(cat.zh)}</span>
      <span class="theme-en">${esc(cat.name)}</span>
      <span class="theme-desc">${esc(cat.desc)}</span>
    </span>
    <span class="theme-foot">
      <span class="theme-count">${(cat.allPosts || cat.posts).length} 篇</span>
      <span class="theme-arrow">${ICONS.arrow}</span>
    </span>
  </a>`;
}

function homeView(data) {
  const { site, posts, categories } = data;
  const recent = posts.slice(0, 5);
  const stats = [
    ['文章', posts.length],
    ['主题', categories.length],
    ['字符', posts.reduce((s, p) => s + p.count, 0)],
    ['年份', `${Math.min(...posts.map((p) => p.year))}—${Math.max(...posts.map((p) => p.year))}`],
  ];

  return `
<section class="hero">
  <div class="hero-inner">
    <p class="eyebrow"><span class="pulse" aria-hidden="true"></span>持续写作 · 读书笔记与工程实践</p>
    <h1 class="hero-title">把工程实践写成<br><em>可以复用的笔记</em>。</h1>
    <p class="hero-lede">${esc(site.description)}</p>
    <div class="hero-actions">
      <a class="btn btn--solid" href="/posts/">浏览全部文章${ICONS.arrow}</a>
      <a class="btn btn--ghost" href="/path/">按主题阅读</a>
    </div>
  </div>
  <dl class="stats">
    ${stats
      .map(
        ([k, v]) => `<div class="stat"><dt>${k}</dt><dd>${typeof v === 'number' ? fmtCount(v) : v}</dd></div>`
      )
      .join('')}
  </dl>
</section>

<section class="section">
  <header class="section-head">
    <h2 class="section-title">主题</h2>
    <a class="section-more" href="/categories/">全部主题 ${ICONS.arrow}</a>
  </header>
  <div class="theme-grid">${categories.map((c, i) => themeCard(c, i + 1)).join('')}</div>
</section>

<section class="section">
  <header class="section-head">
    <h2 class="section-title">最近更新</h2>
    <a class="section-more" href="/posts/">全部 ${posts.length} 篇 ${ICONS.arrow}</a>
  </header>
  <div class="post-rows">${recent.map(postRow).join('')}</div>
</section>

<section class="closing">
  <p class="closing-line"><em>${esc(site.tagline)}</em></p>
  <p class="closing-sub">如果这些笔记对你有帮助，欢迎通过 RSS 订阅更新。</p>
</section>`;
}

function listView(data, opts) {
  const { title, comment, posts } = opts;
  const body = opts.flat ? `<div class="year-groups year-groups--flat">${postRows(posts)}</div>` : `<div class="year-groups">${yearGroups(posts)}</div>`;
  return `
<section class="page-head">
  <p class="eyebrow">${esc(opts.eyebrow || 'Archive')}</p>
  <h1 class="page-title">${esc(title)}</h1>
  ${comment ? `<p class="page-lede">${esc(comment)}</p>` : ''}
  <p class="page-meta">${posts.length} 篇文章 · 按时间倒序</p>
</section>
${body}`;
}

function postView(data, post) {
  const { prev, next } = post.neighbors;
  const toc = post.toc.filter((t) => t.level >= 2);
  const crumbs = post.themeName
    ? `<a href="/posts/">文章</a><span class="crumb-sep">/</span><a href="/categories/${post.categoryPath}/">${esc(post.themeZh)}</a>`
    : '<a href="/posts/">文章</a>';

  const nav = [
    prev
      ? `<a class="post-nav-item post-nav-item--prev" href="${prev.url}"><span class="post-nav-label">上一篇</span><span class="post-nav-title">${esc(prev.title)}</span></a>`
      : '<span class="post-nav-item post-nav-item--empty"></span>',
    next
      ? `<a class="post-nav-item post-nav-item--next" href="${next.url}"><span class="post-nav-label">下一篇</span><span class="post-nav-title">${esc(next.title)}</span></a>`
      : '<span class="post-nav-item post-nav-item--empty"></span>',
  ].join('');

  return `
<div class="post-layout${toc.length > 2 ? '' : ' post-layout--solo'}">
  <article class="post">
    <header class="post-header">
      <nav class="crumbs" aria-label="面包屑">${crumbs}</nav>
      <h1 class="post-title">${esc(post.title)}</h1>
      ${post.summary ? `<p class="post-lead">${esc(post.summary)}</p>` : ''}
      <div class="post-meta">
        <time datetime="${post.dateISO}">${dateHuman(post.date)}</time>
        <span class="dot">·</span><span>${fmtCount(post.count)} 字</span>
        <span class="dot">·</span><span>约 ${post.minutes} 分钟</span>
      </div>
      ${post.tags.length ? `<div class="post-tags">${tagChips(post.tags)}</div>` : ''}
    </header>

    ${
      toc.length > 2
        ? `<details class="toc-mobile">
      <summary>本页目录 <span>${toc.length} 节</span></summary>
      <ol>${toc
        .map(
          (t) =>
            `<li class="toc-item toc-item--h${t.level}"><a href="#${t.id}">${esc(t.text)}</a></li>`
        )
        .join('')}</ol>
    </details>`
        : ''
    }

    <div class="prose" id="prose">${post.html}</div>

    <footer class="post-footer">
      ${toc.length ? '<a class="back-to-top" href="#main">回到顶部 ↑</a>' : ''}
      <nav class="post-nav" aria-label="文章翻页">${nav}</nav>
    </footer>
  </article>
  ${
    toc.length > 2
      ? `<aside class="toc-rail"><nav class="toc" id="toc" aria-label="目录"><p class="toc-title">本页目录</p><ol>${toc
          .map(
            (t) =>
              `<li class="toc-item toc-item--h${t.level}"><a href="#${t.id}">${esc(t.text)}</a></li>`
          )
          .join('')}</ol></nav></aside>`
      : ''
  }
</div>`;
}

function categoriesView(data) {
  const { categories, posts } = data;
  const total = posts.length;
  return `
<section class="page-head">
  <p class="eyebrow">Themes</p>
  <h1 class="page-title">主题</h1>
  <p class="page-lede">把 ${total} 篇文章按知识领域重新组织：从计算机基础到大数据生态，从语言特性到项目实践。</p>
</section>
<div class="theme-grid theme-grid--wide">
  ${categories
    .map((c, i) => {
      const children = c.children || [];
      return `
  <article class="theme-block">
    <a class="theme-block-head" href="/categories/${c.path}/">
      <span class="theme-index">${String(i + 1).padStart(2, '0')}</span>
      <span class="theme-body">
        <span class="theme-name">${esc(c.zh)}</span>
        <span class="theme-en">${esc(c.name)}</span>
        <span class="theme-desc">${esc(c.desc)}</span>
      </span>
      <span class="theme-count">${(c.allPosts || c.posts).length} 篇</span>
    </a>
    ${
      children.length
        ? `<ul class="subthemes">${children
            .map(
              (ch) =>
                `<li><a href="/categories/${ch.path}/">${esc(ch.zh)}<span>${ch.posts.length}</span></a></li>`
            )
            .join('')}</ul>`
        : ''
    }
  </article>`;
    })
    .join('')}
</div>`;
}

function categoryView(data, cat) {
  const isChild = !!cat.parent;
  const back = isChild
    ? `<a href="/categories/${cat.parentPath}/">${esc(cat.parentZh)}</a><span class="crumb-sep">/</span><a href="/categories/">主题</a>`
    : '<a href="/categories/">主题</a>';
  const children = cat.children || [];
  const list = cat.allPosts || cat.posts;
  return `
<section class="page-head">
  <nav class="crumbs" aria-label="面包屑">${back}</nav>
  <p class="eyebrow">${esc(cat.en || cat.name)}</p>
  <h1 class="page-title">${esc(cat.zh)}</h1>
  <p class="page-lede">${esc(cat.desc || '')}</p>
  <p class="page-meta">${list.length} 篇文章</p>
</section>
${
  children.length
    ? `<div class="subthemes subthemes--row">${children
        .map(
          (ch) =>
            `<a class="subtheme-card" href="/categories/${ch.path}/"><strong>${esc(ch.zh)}</strong><span>${ch.posts.length} 篇</span></a>`
        )
        .join('')}</div>`
    : ''
}
<div class="post-rows">${list.map(postRow).join('')}</div>`;
}

function tagsView(data) {
  const { tags } = data;
  return `
<section class="page-head">
  <p class="eyebrow">Tags</p>
  <h1 class="page-title">标签</h1>
  <p class="page-lede">写作时打上的标记，用来横向串起不同主题的文章。</p>
</section>
<ul class="tag-cloud">
  ${tags
    .map(
      (t) =>
        `<li><a href="/tags/${t.slug}/"><span class="tag-name">${esc(t.name)}</span><span class="tag-count">${t.posts.length}</span></a></li>`
    )
    .join('')}
</ul>`;
}

function tagView(data, tag) {
  return `
<section class="page-head">
  <nav class="crumbs" aria-label="面包屑"><a href="/tags/">标签</a></nav>
  <p class="eyebrow">Tag</p>
  <h1 class="page-title">${esc(tag.name)}</h1>
  <p class="page-meta">${tag.posts.length} 篇文章</p>
</section>
<div class="post-rows">${tag.posts.map(postRow).join('')}</div>`;
}

function pathView(data) {
  const { categories } = data;
  return `
<section class="page-head">
  <p class="eyebrow">Reading Path</p>
  <h1 class="page-title">学习路径</h1>
  <p class="page-lede">按主题把文章串成一条阅读线：每个主题下按时间顺序推进，先打基础，再看实现。</p>
</section>
<div class="tracks">
  ${categories
    .map((c, ci) => {
      const list = c.posts.slice().sort((a, b) => a.date - b.date);
      return `
  <section class="track">
    <header class="track-head">
      <p class="track-index">${String(ci + 1).padStart(2, '0')}</p>
      <h2 class="track-title"><a href="/categories/${c.path}/">${esc(c.zh)}</a></h2>
      <p class="track-desc">${esc(c.desc)}</p>
    </header>
    <ol class="track-steps">
      ${list
        .map(
          (p, i) => `
      <li class="track-step">
        <span class="step-num">${String(i + 1).padStart(2, '0')}</span>
        <div class="step-body">
          <a class="step-title" href="${p.url}">${esc(p.title)}</a>
          <p class="step-summary">${esc(excerpt(p.summary || p.text, 84))}</p>
          <p class="step-meta">${p.dateShort} · ${p.minutes} 分钟</p>
        </div>
      </li>`
        )
        .join('')}
    </ol>
  </section>`;
    })
    .join('')}
</div>`;
}

function aboutView(data) {
  const { site, posts } = data;
  const total = posts.length;
  return `
<section class="page-head">
  <p class="eyebrow">About</p>
  <h1 class="page-title">关于</h1>
</section>
<div class="prose about-prose">
  <p>我是 ${esc(site.author)}，数据工程方向的开发者。这个站点是我的公开笔记本：把读书笔记、源码阅读和项目实践整理成可以反复翻看的文字。</p>
  <p>目前收录了 ${total} 篇文章，大致覆盖四个主题：计算机基础（操作系统、网络、分布式）、编程语言（Java 与 Scala）、大数据生态（Hadoop、Hive、HBase、Spark、Flink），以及数仓建模与项目实践。</p>
  <h2>关于这个站点</h2>
  <p>站点在 2021 年用 Hexo + NexT 搭建，2026 年重写：内容原样保留，换掉了主题与构建方式。现在是一个手写的静态生成器，Markdown 源文件经过一次构建输出静态页面，托管在 GitHub Pages 上，每一次推送由 GitHub Actions 自动发布。</p>
  <ul>
    <li>构建：Node.js + 手写生成器（markdown-it 渲染、highlight.js 高亮）</li>
    <li>样式：手写 CSS，无框架，跟随系统深浅色</li>
    <li>搜索：构建时生成索引，前端做本地检索</li>
    <li>部署：GitHub Actions → GitHub Pages</li>
  </ul>
  <h2>联系</h2>
  <p>代码与站点都在 <a href="${esc(site.github)}" target="_blank" rel="noopener noreferrer">GitHub</a> 上，欢迎通过 Issue 指正文章里的错误。也可以用 <a href="/feed.xml">RSS</a> 订阅更新。</p>
</div>`;
}

function searchView() {
  return `
<section class="page-head">
  <p class="eyebrow">Search</p>
  <h1 class="page-title">搜索</h1>
  <p class="page-lede">输入标题、标签或正文里的关键词，支持中文直接检索。</p>
</section>
<div class="search-page" id="search-page">
  <div class="search-field search-field--page">
    ${ICONS.search}
    <input id="search-page-input" type="search" placeholder="例如：Spark、窗口函数、Hive" autocomplete="off" spellcheck="false" aria-label="搜索关键词">
  </div>
  <div class="search-results" id="search-page-results" data-empty="还没有输入关键词"></div>
</div>`;
}

function notFoundView() {
  return `
<section class="notfound">
  <p class="notfound-code">404</p>
  <h1 class="notfound-title">这一页不存在</h1>
  <p class="notfound-lede">可能是链接过期，或者文章还在写作中。可以回到首页，或者直接搜索。</p>
  <div class="hero-actions">
    <a class="btn btn--solid" href="/">回到首页${ICONS.arrow}</a>
    <a class="btn btn--ghost" href="/posts/">全部文章</a>
  </div>
</section>`;
}

module.exports = {
  homeView,
  listView,
  postView,
  categoriesView,
  categoryView,
  tagsView,
  tagView,
  pathView,
  aboutView,
  searchView,
  notFoundView,
};
