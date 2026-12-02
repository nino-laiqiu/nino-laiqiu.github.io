'use strict';

const { esc, legacySlug, excerpt } = require('./text.cjs');
const { ICONS } = require('./layout.cjs');

const fmtCount = (n) => new Intl.NumberFormat('en-US').format(n);

function postRow(post) {
  return `
  <article class="row">
    <time class="row-date" datetime="${post.dateISO}">${post.dateShort}</time>
    <div class="row-body">
      <h3 class="row-title"><a href="${post.url}">${esc(post.title)}</a></h3>
      <p class="row-summary">${esc(excerpt(post.summary || post.text, 92))}</p>
    </div>
    ${post.themeZh ? `<a class="row-theme" href="/categories/${post.categoryPath}/">${esc(post.themeZh)}</a>` : '<span class="row-theme"></span>'}
  </article>`;
}

function postRows(posts) {
  return `<div class="rows">${posts.map(postRow).join('')}</div>`;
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
    <section class="year">
      <header class="year-head"><h2>${year}</h2><span>${list.length} 篇</span></header>
      <div class="rows">${list.map(postRow).join('')}</div>
    </section>`
    )
    .join('');
}

function homeView(data) {
  const { site, posts, categories, tags } = data;
  const newest = posts[0];
  const oldest = posts[posts.length - 1];
  const span = `${oldest.dateShort.slice(0, 7)} — ${newest.dateShort.slice(0, 7)}`;
  const maxCount = Math.max(...categories.map((c) => (c.allPosts || c.posts).length));

  // 精选：frontmatter featured 决定，取 4；没标则退化为最新 4 篇
  const marked = posts.filter((p) => p.featured);
  const pick = (marked.length ? marked : posts).slice(0, 4);
  const pickSet = new Set(pick.map((p) => p.url));
  const [lead, ...side] = pick;
  // 近期：2022 年以后（含 2022）且不在精选里，取 3
  const recent = posts.filter((p) => !pickSet.has(p.url) && p.year >= 2022).slice(0, 3);
  // 早期：其余全部（2020–2021），默认折叠
  const early = posts.filter((p) => !pickSet.has(p.url) && p.year < 2022);
  const readTime = (minutes) => (minutes >= 90 ? `约 ${Math.round(minutes / 60)} 小时` : `约 ${minutes} 分钟`);
  const featuredMark = (p, i) => {
    const lead = i === 0;
    return `
      <article class="f-card${lead ? ' f-card--lead' : ' f-card--side'}">
        <a href="${p.url}">
          <span class="f-tag">${esc(p.themeZh || '笔记')}</span>
          ${lead && p.series ? `<span class="f-series">✦ ${esc(p.series)} · 第 ${p.seriesNo} 篇</span>` : ''}
          <h3 class="f-title">${esc(p.title)}</h3>
          ${lead ? `<p class="f-sum">${esc(excerpt(p.summary || p.text, 150))}</p>
          <div class="f-tags">${(p.tags || []).slice(0, 4).map((t) => `<span class="f-tag-pill">${esc(t)}</span>`).join('')}</div>
          <span class="f-cta">阅读全文 <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span>
          <span class="f-meta">${p.dateShort} · ${fmtCount(p.count)} 字 · ${readTime(p.minutes)}</span>` : `<span class="f-meta">${p.dateShort} · ${readTime(p.minutes)}</span>`}
        </a>
      </article>`;
  };

  const [leadPost, ...sidePosts] = pick;

  return `
<section class="hero-panel wrap">
  <span class="deco deco--note" aria-hidden="true">♪</span>
  <span class="deco deco--spark deco--spark1" aria-hidden="true">✧</span>
  <span class="deco deco--spark deco--spark2" aria-hidden="true">✧</span>
  <span class="deco deco--heart" aria-hidden="true">♥</span>

  <div class="hero-inner">
    <div class="hero-main">
      <p class="hero-tag"><span aria-hidden="true">♪</span> 持续写作 · 读书笔记与工程实践</p>
      <h1 class="hero-greet">你好吖 I&#39;m <span class="hero-name">nino</span><button class="hero-heart" type="button" aria-label="点一下这颗心"><svg class="heart-svg" viewBox="0 0 32 32" aria-hidden="true" focusable="false"><defs><linearGradient id="hg" x1="6" y1="4" x2="26" y2="28" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffe1ee"/><stop offset=".46" stop-color="#ff9ec6"/><stop offset="1" stop-color="#8fc0ff"/></linearGradient><radialGradient id="hs" cx="11" cy="10" r="9" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient><linearGradient id="hsw" x1="0" y1="0" x2="1" y2=".6"><stop offset="0" stop-color="#ffffff" stop-opacity="0"/><stop offset=".5" stop-color="#ffffff" stop-opacity=".9"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></linearGradient><clipPath id="hc"><path d="M16 27C16 27 4.5 19.8 4.5 12.4C4.5 8.6 7.4 6 10.7 6C13.1 6 14.9 7.4 16 9.2C17.1 7.4 18.9 6 21.3 6C24.6 6 27.5 8.6 27.5 12.4C27.5 19.8 16 27 16 27Z"/></clipPath></defs><circle class="heart-ring" cx="16" cy="16" r="13.5"/><path class="heart-body" d="M16 27C16 27 4.5 19.8 4.5 12.4C4.5 8.6 7.4 6 10.7 6C13.1 6 14.9 7.4 16 9.2C17.1 7.4 18.9 6 21.3 6C24.6 6 27.5 8.6 27.5 12.4C27.5 19.8 16 27 16 27Z"/><path class="heart-shine" d="M16 27C16 27 4.5 19.8 4.5 12.4C4.5 8.6 7.4 6 10.7 6C13.1 6 14.9 7.4 16 9.2C17.1 7.4 18.9 6 21.3 6C24.6 6 27.5 8.6 27.5 12.4C27.5 19.8 16 27 16 27Z"/><g clip-path="url(#hc)"><rect class="heart-sweep" x="-34" y="-12" width="20" height="56" fill="url(#hsw)" transform="rotate(16 16 16)"/></g><g class="heart-sparks"><circle cx="7" cy="9" r="1.3"/><circle cx="26" cy="11" r="1.1"/><circle cx="23" cy="25" r=".9"/><circle cx="11" cy="26" r="1"/></g></svg></button><span class="hero-status"><span class="hero-status-bar" aria-hidden="true">｜</span>日常放送中</span></h1>
      <p class="hero-line">愿我们在清醒的明天再会</p>
      <div class="hero-chips">
        <span class="chip"><span class="chip-ico" aria-hidden="true">✿</span>数据工程</span>
        <span class="chip"><span class="chip-ico" aria-hidden="true">✦</span>认真生活</span>
        <span class="chip"><span class="chip-ico" aria-hidden="true">♡</span>读书笔记</span>
      </div>
      <div class="hero-links">
        <a class="round-link" href="${esc(site.github)}" target="_blank" rel="noopener noreferrer" aria-label="GitHub">${ICONS.github}</a>
        <a class="round-link" href="/feed.xml" aria-label="RSS">${ICONS.rss}</a>
        <button type="button" class="round-link round-music" data-music aria-label="播放音乐" title="播放 / 暂停音乐"><span class="music-state">${ICONS.music}</span></button>
        <a class="round-link" href="/archives/" aria-label="归档">${ICONS.archive}</a>
      </div>
    </div>

    <div class="hero-avatar-wrap">
      <span class="hero-frame" aria-hidden="true"></span>
      <div class="hero-avatar">
        <img src="/assets/img/avatar.webp" alt="${esc(site.author)}" width="248" height="248">
      </div>
      <span class="hero-avatar-tag">今日也在写笔记</span>
    </div>
  </div>

  <button class="hero-scroll" type="button" data-scroll-next aria-label="向下浏览"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9.5l6 6 6-6"/></svg></button>
  </section>

<section class="wrap stats-strip">
  <dl class="stats">
    <div class="stat"><dt>文章</dt><dd>${posts.length}</dd></div>
    <div class="stat"><dt>字数</dt><dd>${fmtCount(posts.reduce((sum, post) => sum + (post.count || 0), 0))}</dd></div>
    <div class="stat"><dt>主题</dt><dd>${categories.length}</dd></div>
    <div class="stat"><dt>标签</dt><dd>${tags.length}</dd></div>
    <div class="stat"><dt>访客</dt><dd><span id="busuanzi_value_site_uv">–</span></dd></div>
    <div class="stat stat--wide"><dt>时间跨度</dt><dd>${span}</dd></div>
    <div class="stat stat--wide"><dt>最近更新</dt><dd>${newest.dateShort}</dd></div>
  </dl>
</section>

<section class="wrap home-featured">
  <div class="index-bar">
    <h2>精选</h2>
    <span>${pick.length} 篇</span>
  </div>
  <div class="featured-grid">
    ${featuredMark(leadPost, 0)}
    <div class="f-sides">
      ${sidePosts.map((p, i) => featuredMark(p, i + 1)).join('')}
    </div>
  </div>
</section>

<section class="wrap home-recent">
  <div class="index-bar">
    <h2>近期文章</h2>
  </div>
  ${postRows(recent)}
</section>

<details class="wrap home-early">
  <summary class="index-bar">
    <h2>早期笔记</h2>
    <span>2020–2021 · ${early.length} 篇</span>
  </summary>
  ${postRows(early)}
</details>`;
}

function pageHead(opts) {
  return `
<section class="page-head">
  <div class="wrap">
    ${opts.crumbs ? `<nav class="crumbs" aria-label="面包屑">${opts.crumbs}</nav>` : ''}
    <h1 class="page-title">${esc(opts.title)}</h1>
    ${opts.lede ? `<p class="page-lede">${esc(opts.lede)}</p>` : ''}
    ${opts.meta ? `<p class="page-meta">${esc(opts.meta)}</p>` : ''}
  </div>
</section>`;
}

function listView(data, opts) {
  const { title, comment, posts } = opts;
  const body = opts.flat
    ? `<div class="rows">${posts.map(postRow).join('')}</div>`
    : `<div class="years">${yearGroups(posts)}</div>`;
  return (
    pageHead({ title, lede: comment, meta: `${posts.length} 篇 · 按时间倒序` }) +
    `<div class="wrap list-body">${body}</div>`
  );
}

function postView(data, post) {
  const readTime = (minutes) => (minutes >= 90 ? `约 ${Math.round(minutes / 60)} 小时` : `约 ${minutes} 分钟`);
  const fullToc = post.toc.filter((t) => t.level <= 3);
  // 合订本式长文（上百个标题）只列章节，避免目录无法使用
  const toc = fullToc.length > 40 ? fullToc.filter((t) => t.level <= 1) : fullToc;
  const crumbs = post.themeName
    ? `<a href="/categories/">主题</a><span>/</span><a href="/categories/${post.categoryPath}/">${esc(post.themeZh)}</a>`
    : '<a href="/posts/">文章</a>';

  // 系列盒子：同一 series 按 seriesNo 排序，当前篇加粗
  const seriesPosts = post.series
    ? data.posts
        .filter((p) => p.series === post.series)
        .sort((a, b) => (a.seriesNo || 0) - (b.seriesNo || 0) || (a.date - b.date))
    : [];
  const seriesBox =
    seriesPosts.length > 1
      ? `
    <div class="series-box">
      <p class="series-head"><span aria-hidden="true">✦</span>系列 · ${esc(post.series)} · 第 ${post.seriesNo || 1}/${seriesPosts.length} 篇</p>
      <ol class="series-list">
        ${seriesPosts
          .map(
            (sp) =>
              sp === post
                ? `<li class="is-current"><span>${esc(sp.title)}</span></li>`
                : `<li><a href="${sp.url}">${esc(sp.title)}</a></li>`
          )
          .join('')}
      </ol>
    </div>`
      : '';

  const relatedCards = (post.related || [])
    .slice(0, 3)
    .map(
      (r) => `
      <a class="related-card" href="${r.url}">
        <span class="related-theme">${esc(r.themeZh || '笔记')}</span>
        <span class="related-title">${esc(r.title)}</span>
        <span class="related-meta">${r.dateShort} · ${readTime(r.minutes)}</span>
      </a>`
    )
    .join('');

  const tocList = toc.length
    ? `<nav class="toc" id="toc" aria-label="本页目录">${toc
        .map(
          (t) =>
            `<a class="toc-item toc-item--h${t.level}" href="#${t.id}">${esc(t.text)}</a>`
        )
        .join('')}</nav>`
    : '';

  return `
<div class="post-grid wrap">
  <aside class="post-aside">
    <a class="post-theme" href="/categories/${post.categoryPath}/">${esc(post.themeZh || '笔记')}</a>
    <dl class="post-facts">
      <dt>发布</dt><dd><time datetime="${post.dateISO}">${post.dateShort.replace(/\./g, '-')}</time></dd>
      <dt>字数</dt><dd>${fmtCount(post.count)}</dd>
      <dt>阅读</dt><dd>${readTime(post.minutes)}</dd>
    </dl>
    ${tocList}
  </aside>

  <article class="post">
    <header class="post-head">
      <h1 class="post-title">${esc(post.title)}</h1>
      ${seriesBox}
      ${post.summary ? `<p class="post-lede">${esc(post.summary)}</p>` : ''}
      <div class="post-meta">
        <time datetime="${post.dateISO}">${post.dateShort}</time>
        <span>${(post.tags || []).map((t) => `<a href="/tags/${legacySlug(t)}/">${esc(t)}</a>`).join('')}</span>
      </div>
    </header>

    ${
      toc.length > 3
        ? `<details class="toc-mobile"><summary>本页目录<span>${toc.length} 节</span></summary><nav class="toc">${toc
            .map((t) => `<a class="toc-item toc-item--h${t.level}" href="#${t.id}">${esc(t.text)}</a>`)
            .join('')}</nav></details>`
        : ''
    }

    <div class="prose" id="prose">${post.html}</div>

    <footer class="post-foot">
      <section class="related" aria-label="相关文章">
        <h2 class="related-head">相关文章</h2>
        <div class="related-grid">${relatedCards}</div>
      </section>
    </footer>

    <section class="comments" id="comments">
      <h2 class="comments-title">评论</h2>
      <div class="giscus"></div>
      <script src="https://giscus.app/client.js"
        data-repo="nino-laiqiu/nino-laiqiu.github.io"
        data-repo-id="MDEwOlJlcG9zaXRvcnkzMDYzMTg5NzI="
        data-category="Announcements"
        data-category-id="DIC_kwDOEkIOfM4DMOCL"
        data-mapping="pathname"
        data-strict="0"
        data-reactions-enabled="1"
        data-emit-metadata="0"
        data-input-position="top"
        data-theme="light"
        data-lang="zh-CN"
        data-loading="lazy"
        async></script>
    </section>
  </article>
</div>`;
}

function categoriesView(data) {
  const { categories, posts } = data;
  return (
    pageHead({
      title: '主题',
      lede: `把 ${posts.length} 篇文章按知识领域重新组织：从计算机基础到大数据生态，从语言特性到项目实践。`,
    }) +
    `<div class="wrap">
  <div class="theme-list">
    ${categories
      .map(
        (c) => `
    <section class="theme-row">
      <a class="theme-main" href="/categories/${c.path}/">
        <span class="theme-name">${esc(c.zh)}</span>
        <span class="theme-desc">${esc(c.desc)}</span>
      </a>
      <div class="theme-side">
        <span class="theme-count">${(c.allPosts || c.posts).length} 篇</span>
        ${
          (c.children || []).length
            ? `<span class="theme-subs">${c.children
                .map((ch) => `<a href="/categories/${ch.path}/">${esc(ch.zh)}<em>${ch.posts.length}</em></a>`)
                .join('')}</span>`
            : ''
        }
      </div>
    </section>`
      )
      .join('')}
  </div>
</div>`
  );
}

function categoryView(data, cat) {
  const isChild = !!cat.parent;
  const crumbs = isChild
    ? `<a href="/categories/">主题</a><span>/</span><a href="/categories/${cat.parentPath}/">${esc(cat.parentZh)}</a>`
    : '<a href="/categories/">主题</a>';
  const children = cat.children || [];
  const list = cat.allPosts || cat.posts;
  return (
    pageHead({
      title: cat.zh,
      crumbs,
      lede: cat.desc || '',
      meta: `${list.length} 篇`,
    }) +
    `<div class="wrap list-body">
  ${
    children.length
      ? `<div class="subtheme-links">${children
          .map((ch) => `<a href="/categories/${ch.path}/">${esc(ch.zh)}<span>${ch.posts.length}</span></a>`)
          .join('')}</div>`
      : ''
  }
  ${postRows(list)}
</div>`
  );
}

function tagsView(data) {
  const { tags } = data;
  return (
    pageHead({ title: '标签', lede: '写作时打上的标记，用来横向串起不同主题的文章。' }) +
    `<div class="wrap list-body">
  <div class="tag-rows">
    ${tags
      .map(
        (t) =>
          `<a class="tag-row" href="/tags/${t.slug}/"><span class="tag-name">${esc(t.name)}</span><span class="tag-count">${t.posts.length}</span></a>`
      )
      .join('')}
  </div>
</div>`
  );
}

function tagView(data, tag) {
  return (
    pageHead({
      title: tag.name,
      crumbs: '<a href="/tags/">标签</a>',
      meta: `${tag.posts.length} 篇`,
    }) + `<div class="wrap list-body">${postRows(tag.posts)}</div>`
  );
}


function searchView() {
  return (
    pageHead({ title: '搜索', lede: '输入标题、标签或正文里的关键词，支持中文直接检索。' }) +
    `<div class="wrap">
  <div class="search-page" id="search-page">
    <div class="search-field search-field--page">
      ${ICONS.search}
      <input id="search-page-input" type="search" placeholder="例如：Spark、窗口函数、Hive" autocomplete="off" spellcheck="false" aria-label="搜索关键词">
    </div>
    <div class="search-themes" id="search-themes-page" role="group" aria-label="按主题筛选"></div>
    <div class="search-results" id="search-page-results" data-empty="还没有输入关键词"></div>
  </div>
</div>`
  );
}

function aboutView(data) {
  const site = data.site;
  const count = data.posts.length;
  return `
${pageHead({ title: '关于', lede: '一个数据工程方向的开发者，把读书笔记、源码阅读和项目实践整理成可以反复翻看的文字。' })}
<div class="wrap">
  <section class="about-card">
    <img class="about-avatar" src="/assets/img/avatar.webp" alt="${esc(site.author)}" width="132" height="132">
    <div class="about-card-main">
      <p class="about-hello">Hi，我是 <strong>${esc(site.author)}</strong></p>
      <p class="about-line">做数据仓库与实时计算，喜欢把踩过的坑写成能复用的东西。</p>
      <p class="about-links">
        <a href="https://github.com/nino-laiqiu" target="_blank" rel="noopener">GitHub</a>
        <a href="/feed.xml">RSS</a>
        <a href="/posts/">全部笔记</a>
      </p>
    </div>
  </section>

  <div class="about-body">
    <div class="prose">
      <h2>这里写了什么</h2>
      <p>目前有 ${count} 篇笔记，大致分成几类：</p>
      <ul>
        <li><strong>大数据生态</strong>：Hadoop、Hive、HBase、Spark、Flink 的原理与调优实践</li>
        <li><strong>数据分析</strong>：ClickHouse 上的漏斗、留存、路径分析，以及 SQL 速查与练习题</li>
        <li><strong>项目实践</strong>：数仓建模与数据驱动决策，从需求到落地</li>
        <li><strong>计算机基础</strong>：操作系统、网络、分布式理论与算法</li>
      </ul>

      <h2>联系</h2>
      <p>有问题欢迎直接在 <a href="https://github.com/nino-laiqiu/nino-laiqiu.github.io/issues" target="_blank" rel="noopener">GitHub Issue</a> 里提，或者用 <a href="/feed.xml">RSS</a> 订阅更新。</p>
    </div>
  </div>
</div>`;
}

function notFoundView() {
  return `
<section class="notfound">
  <div class="wrap">
    <p class="notfound-code">404</p>
    <h1 class="notfound-title">这一页不存在</h1>
    <p class="notfound-lede">可能是链接过期，或者文章还在写作中。可以回到首页，或者直接搜索。</p>
    <p class="notfound-links"><a href="/">回到首页</a><a href="/posts/">全部文章</a><button type="button" data-search-open>搜索</button></p>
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
  searchView,
  aboutView,
  notFoundView,
};











