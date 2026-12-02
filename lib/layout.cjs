'use strict';

const { esc } = require('./text.cjs');

const ICONS = {
  search:
    '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6.2"/><path d="M15.5 15.5L20 20"/></svg>',
  close:
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  github:
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M12 2C6.48 2 2 6.58 2 12.23c0 4.52 2.87 8.35 6.84 9.7.5.1.68-.22.68-.49v-1.72c-2.78.62-3.37-1.37-3.37-1.37-.45-1.18-1.11-1.5-1.11-1.5-.91-.64.07-.62.07-.62 1 .07 1.53 1.05 1.53 1.05.9 1.57 2.36 1.12 2.93.86.09-.67.35-1.12.63-1.38-2.22-.26-4.56-1.14-4.56-5.06 0-1.12.39-2.03 1.03-2.75-.1-.26-.45-1.3.1-2.71 0 0 .84-.28 2.75 1.05a9.3 9.3 0 0 1 5 0c1.91-1.33 2.75-1.05 2.75-1.05.55 1.41.2 2.45.1 2.71.64.72 1.03 1.63 1.03 2.75 0 3.93-2.34 4.8-4.57 5.05.36.32.68.94.68 1.9v2.82c0 .27.18.6.69.49A10.06 10.06 0 0 0 22 12.23C22 6.58 17.52 2 12 2Z"/></svg>',
  rss:
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><circle cx="6.2" cy="17.8" r="2.2"/><path d="M4 10.2a9.8 9.8 0 0 1 9.8 9.8h2.6A12.4 12.4 0 0 0 4 7.6v2.6Z"/><path d="M4 4a16 16 0 0 1 16 16h2.6A18.6 18.6 0 0 0 4 1.4V4Z"/></svg>',
  archive:
    '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 7.5h17v12h-17z"/><path d="M2.5 3.5h19v4h-19z"/><path d="M9.5 12h5"/></svg>',
  sun:
    '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.6v2.2M12 19.2v2.2M2.6 12h2.2M19.2 12h2.2M5.4 5.4l1.6 1.6M17 17l1.6 1.6M18.6 5.4 17 7M7 17l-1.6 1.6"/></svg>',
  moon:
    '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.5 14.6A8.6 8.6 0 0 1 9.4 3.5a8.7 8.7 0 1 0 11.1 11.1Z"/></svg>',
  music:
    '<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M9 18.5a3.5 3.5 0 0 1-7 .1 3.5 3.5 0 0 1 2.4-3.34L4.6 4.2a1.2 1.2 0 0 1 .98-1.17l12.6-2.6a1.2 1.2 0 0 1 1.4 1.18v12.4A3.5 3.5 0 0 1 12.5 14 3.5 3.5 0 0 1 11 10.6V6.3L8.1 6.9v11.6h.02ZM10 18.5c.53-.58.82-1.33.82-2.14L10 4.9z"/></svg>',
  pause:
    '<svg viewBox="0 0 24 24" width="17" height="17" fill="currentColor" aria-hidden="true"><path d="M8 5.5h2.6v13H8zM13.4 5.5H16v13h-2.6z"/></svg>',
};

const NAV = [
  { href: '/posts/', label: '文章', key: 'posts' },
  { href: '/categories/', label: '主题', key: 'themes' },
  { href: '/about/', label: '关于', key: 'about' },
];

function searchDialog() {
  return `
<dialog class="search-dialog" id="search-dialog" aria-label="站内搜索">
  <div class="search-panel">
    <div class="search-field">
      ${ICONS.search}
      <input id="search-input" type="search" placeholder="搜索标题、标签或正文" autocomplete="off" spellcheck="false" aria-label="搜索关键词">
      <button class="search-close" type="button" data-search-close aria-label="关闭搜索">${ICONS.close}</button>
    </div>
    <div class="search-themes" id="search-themes-dialog" role="group" aria-label="按主题筛选"></div>
    <div class="search-results" id="search-results" data-empty="输入关键词开始搜索"></div>
    <div class="search-hints"><span><kbd>↑</kbd><kbd>↓</kbd> 选择</span><span><kbd>↵</kbd> 打开</span><span><kbd>esc</kbd> 关闭</span></div>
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

  const siteName = site.displayTitle || site.title;
const fullTitle = title ? `${title} — ${siteName}` : siteName;
  const desc = description || site.description;
  const nav = NAV.map(
    (n) => `<a href="${n.href}"${n.key === active ? ' aria-current="page"' : ''}>${n.label}</a>`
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
<meta property="og:site_name" content="${esc(siteName)}">
<meta property="og:type" content="${ogType}">
<meta property="og:title" content="${esc(title || siteName)}">
<meta property="og:description" content="${esc(desc)}">
${canonical ? `<meta property="og:url" content="${esc(canonical)}">` : ''}
<meta name="twitter:card" content="summary_large_image">
<meta property="og:image" content="${esc(site.url)}/assets/img/og-cover.jpg">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(siteName)}">
<meta name="twitter:image" content="${esc(site.url)}/assets/img/og-cover.jpg">
<meta name="theme-color" id="theme-color" content="#17111c">
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="alternate" type="application/rss+xml" title="${esc(site.title)}" href="/feed.xml">
<link rel="preload" href="/assets/fonts/archivo-latin-600-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/jetbrains-mono-latin-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/css/site.css">
<script>
(function () {
  try {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (sessionStorage.getItem('intro-seen')) return;
    document.documentElement.classList.add('intro-first');
  } catch (e) {}
})();
</script>
<script>
(function () {
  try {
    var stored = localStorage.getItem('theme');
    var dark = stored ? stored === 'dark' : true; // 默认深色
    if (dark) {
      document.documentElement.setAttribute('data-theme', 'dark');
      var tm = document.getElementById('theme-color');
      if (tm) tm.setAttribute('content', '#17111c');
    }
  } catch (e) {}
})();
</script>
${extraHead}
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ''}>
<div class="intro" id="intro" aria-hidden="true">
  <video class="intro-video" id="intro-video" src="/assets/intro/intro.mp4" poster="/assets/intro/intro-poster.jpg" playsinline preload="none"></video>
  <button class="intro-play" type="button" data-intro-play><span class="intro-play-icon" aria-hidden="true">▶</span><span>点击进入</span></button>
  <button class="intro-skip" type="button" data-intro-skip>跳过</button>
</div>
<a class="skip-link" href="#main">跳到正文</a>
<div class="progress" aria-hidden="true"><span id="read-progress-bar"></span></div>
<header class="site-header">
  <div class="wrap header-in">
    <a class="brand" href="/"><img class="brand-avatar" src="/assets/img/brand-avatar.jpg" alt="" width="26" height="26"><span>${esc(site.title)}</span></a>
    <nav class="site-nav" aria-label="主导航">${nav}</nav>
    <button class="search-btn" type="button" data-search-open aria-label="搜索">${ICONS.search}</button>
    <button class="theme-btn" type="button" data-theme-toggle aria-label="切换深色模式" aria-pressed="false"><span class="theme-ico theme-ico--sun">${ICONS.sun}</span><span class="theme-ico theme-ico--moon">${ICONS.moon}</span></button>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="site-footer">
  <div class="wrap footer-in">
    <div class="footer-left">
      <p class="footer-name">${esc(site.author)}</p>
      <p class="footer-note">${esc(site.tagline)}</p>
    </div>
    <div class="footer-right">
      <a href="/feed.xml">RSS</a>
      <a href="/archives/">归档</a>
      <a href="${esc(site.github)}" target="_blank" rel="noopener noreferrer">GitHub</a>
      <span class="footer-copy">© ${site.since}–${new Date().getFullYear()}</span>
    </div>
  </div>
</footer>
${searchDialog()}
<script async src="https://busuanzi.icerecord.com/busuanzi.2.3/busuanzi.pure.mini.js"></script>
<script src="/assets/js/live2d-loader.js" defer></script>
<script src="/assets/js/site.js" defer></script>
</body>
</html>`;
}

module.exports = { layout, ICONS };









