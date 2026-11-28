'use strict';

const { esc } = require('./text.cjs');

const ICONS = {
  search:
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/></svg>',
  theme:
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path class="sun" d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M18.4 5.6L17 7M7 17l-1.4 1.4"/><circle cx="12" cy="12" r="4"/></svg>',
  arrow:
    '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M13 6l6 6-6 6"/></svg>',
  close:
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
};

const NAV = [
  { href: '/posts/', label: '文章', key: 'posts' },
  { href: '/categories/', label: '主题', key: 'themes' },
  { href: '/path/', label: '学习路径', key: 'path' },
  { href: '/about/', label: '关于', key: 'about' },
];

function searchDialog() {
  return `
<dialog class="search-dialog" id="search-dialog" aria-label="站内搜索">
  <div class="search-panel">
    <div class="search-field">
      ${ICONS.search}
      <input id="search-input" type="search" placeholder="搜索文章标题、标签或内容…" autocomplete="off" spellcheck="false" aria-label="搜索关键词">
      <button class="search-close" type="button" data-search-close aria-label="关闭搜索">${ICONS.close}</button>
    </div>
    <div class="search-results" id="search-results" data-empty="输入关键词开始搜索"></div>
    <div class="search-hints">
      <span><kbd>↑</kbd><kbd>↓</kbd> 移动</span>
      <span><kbd>↵</kbd> 打开</span>
      <span><kbd>esc</kbd> 关闭</span>
    </div>
  </div>
</dialog>`;
}

function layout(opts) {
  const {
    site,
    title,
    description,
    canonical,
    body,
    active = '',
    bodyClass = '',
    ogType = 'website',
    extraHead = '',
  } = opts;

  const fullTitle = title ? `${title} — ${site.title}` : `${site.title} — ${site.tagline}`;
  const desc = description || site.description;
  const nav = NAV.map(
    (n) =>
      `<a href="${n.href}"${n.key === active ? ' class="is-active" aria-current="page"' : ''}>${n.label}</a>`
  ).join('');

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(desc)}">
<meta name="author" content="${esc(site.author)}">
${canonical ? `<link rel="canonical" href="${esc(canonical)}">` : ''}
<meta property="og:site_name" content="${esc(site.title)}">
<meta property="og:type" content="${ogType}">
<meta property="og:title" content="${esc(title || site.title)}">
<meta property="og:description" content="${esc(desc)}">
${canonical ? `<meta property="og:url" content="${esc(canonical)}">` : ''}
<meta name="twitter:card" content="summary">
<meta name="theme-color" content="#f8f6f1" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#101113" media="(prefers-color-scheme: dark)">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="alternate" type="application/rss+xml" title="${esc(site.title)}" href="/feed.xml">
<link rel="preload" href="/assets/fonts/instrument-serif-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/css/site.css">
<script>
(function(){try{var t=localStorage.getItem('theme');if(t!=='light'&&t!=='dark'){t=window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';}document.documentElement.setAttribute('data-theme',t);}catch(e){document.documentElement.setAttribute('data-theme','light');}})();
</script>
${extraHead}
</head>
<body class="${bodyClass}">
<div class="read-progress" aria-hidden="true"><span id="read-progress-bar"></span></div>
<a class="skip-link" href="#main">跳到正文</a>
<header class="site-header">
  <div class="header-inner">
    <a class="brand" href="/">
      <span class="brand-mark">${esc(site.title)}</span>
      <span class="brand-dot" aria-hidden="true">.</span>
    </a>
    <nav class="site-nav" aria-label="主导航">${nav}</nav>
    <div class="header-tools">
      <button class="icon-btn" type="button" data-search-open aria-label="搜索（按 / 或 ⌘K）">${ICONS.search}</button>
      <button class="icon-btn" type="button" data-theme-toggle aria-label="切换深浅色">${ICONS.theme}</button>
    </div>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="site-footer">
  <div class="footer-inner">
    <div class="footer-left">
      <p class="footer-name">${esc(site.author)}</p>
      <p class="footer-tagline">${esc(site.tagline)}</p>
    </div>
    <div class="footer-right">
      <a href="/feed.xml">RSS</a>
      <a href="${esc(site.github)}" target="_blank" rel="noopener noreferrer">GitHub</a>
      <a href="/posts/">归档</a>
      <p class="footer-copy">© ${site.since}–${new Date().getFullYear()} · 内容未经授权禁止转载</p>
    </div>
  </div>
</footer>
${searchDialog()}
<script src="/assets/js/site.js" defer></script>
</body>
</html>`;
}

module.exports = { layout, ICONS };
