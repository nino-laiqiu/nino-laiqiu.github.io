'use strict';

const MarkdownIt = require('markdown-it');
const hljs = require('highlight.js');
const { esc } = require('./text.cjs');

function createMarkdown() {
  const md = new MarkdownIt({
    html: true,
    linkify: true,
    breaks: true,
    typographer: false,
  });

  // 给标题分配稳定 id 并收集目录
  md.core.ruler.after('inline', 'heading_toc', (state) => {
    const toc = [];
    const excerpt = [];
    let n = 0;
    const tokens = state.tokens;
    // 取出行内 token 的可见文字：文本、行内代码，以及原始 HTML（去掉标签）
    const inlineText = (inline) =>
      ((inline && inline.children) || [])
        .filter((c) => c.type === 'text' || c.type === 'code_inline' || c.type === 'html_inline')
        .map((c) => (c.type === 'html_inline' ? c.content.replace(/<[^>]*>/g, '') : c.content))
        .join('')
        .replace(/\s+/g, ' ')
        .trim();
    for (let i = 0; i < tokens.length; i++) {
      if (tokens[i].type === 'paragraph_open' && tokens[i + 1] && tokens[i + 1].type === 'inline') {
        if (excerpt.length === 0) {
          const text = inlineText(tokens[i + 1]);
          if (text && !/^[\d\s.,:;+\-*/=(){}[\]]{8,}$/.test(text)) excerpt.push(text);
        }
      }
      if (tokens[i].type !== 'heading_open') continue;
      const level = Number(tokens[i].tag.slice(1));
      const text = inlineText(tokens[i + 1]);
      n += 1;
      const id = 'h-' + n;
      tokens[i].attrSet('id', id);
      if (level === 1 || level === 2 || level === 3) {
        toc.push({ level, text, id });
      }
    }
    state.env.toc = toc;
    state.env.excerpt = excerpt[0] || '';
  });

  // 代码块：带语言标签与复制按钮
  const renderCodeBlock = (code, lang) => {
    const known = lang && hljs.getLanguage(lang);
    const label = lang || 'text';
    let body;
    if (known) {
      body = hljs.highlight(code, { language: lang, ignoreIllegals: true }).value;
    } else {
      body = esc(code);
    }
    return (
      '<figure class="code">' +
      '<figcaption class="code-head"><span class="code-lang">' + esc(label) + '</span>' +
      '<button class="copy" type="button" aria-label="复制代码">复制</button></figcaption>' +
      '<pre class="code-body"><code class="hljs' + (known ? ' language-' + esc(lang) : '') + '">' + body + '</code></pre>' +
      '</figure>'
    );
  };

  const guessLang = (code) => {
    if (/^\s*(public|private|protected)\s+(static\s+)?(class|void|interface)\b/m.test(code) || /@Override/.test(code)) return 'java';
    if (/^\s*(SELECT|INSERT|CREATE|WITH)\b/im.test(code) && /\bFROM\b/i.test(code)) return 'sql';
    if (/^\s*(def|class)\s+\w+\(/m.test(code) && /:$/m.test(code)) return 'python';
    if (/^\s*(val|def)\s+\w+\s*[=:(]/m.test(code) && /\bdef\s+main\b|\bobject\s+\w+/.test(code)) return 'scala';
    return '';
  };

  md.renderer.rules.fence = (tokens, idx) => {
    const token = tokens[idx];
    const info = (token.info || '').trim();
    const lang = info.split(/\s+/)[0] || '';
    const code = token.content.replace(/\n$/, '');
    if (!code.trim()) return '';
    return renderCodeBlock(code, lang);
  };

  // 缩进代码块也走同一套外观，并尽量猜出语言
  md.renderer.rules.code_block = (tokens, idx) => {
    const code = tokens[idx].content.replace(/\n$/, '');
    if (!code.trim()) return '';
    return renderCodeBlock(code, guessLang(code));
  };

  // 表格横向滚动容器：统一在 render 后包一层，兼容 markdown 表格与原文里的裸 <table>

  // 外链新窗口 + 标记
  const defaultLinkOpen = md.renderer.rules.link_open || ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options));
  md.renderer.rules.link_open = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    const href = token.attrGet('href') || '';
    if (/^(https?:)?\/\//i.test(href) && !/nino-laiqiu\.github\.io/.test(href)) {
      token.attrSet('target', '_blank');
      token.attrSet('rel', 'noopener noreferrer');
      token.attrSet('class', 'ext');
    }
    return defaultLinkOpen(tokens, idx, options, env, self);
  };

  const defaultImage = md.renderer.rules.image || ((tokens, idx, options, env, self) => self.renderToken(tokens, idx, options));
  md.renderer.rules.image = (tokens, idx, options, env, self) => {
    tokens[idx].attrSet('loading', 'lazy');
    tokens[idx].attrSet('decoding', 'async');
    return defaultImage(tokens, idx, options, env, self);
  };

  return md;
}

const md = createMarkdown();

function renderMarkdown(src) {
  const env = {};
  let html = md.render(src, env);
  html = html.replace(/<table\b[\s\S]*?<\/table>/gi, (table) => `<div class="table-wrap">${table}</div>`);
  return { html, toc: env.toc || [], excerpt: env.excerpt || '' };
}

module.exports = { renderMarkdown };
