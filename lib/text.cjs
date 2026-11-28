'use strict';

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

// 旧站 URL 规则：空格换成连字符、保留大小写（/tags/Reading-Books/）
function legacySlug(name) {
  return String(name).trim().replace(/\s+/g, '-');
}

function dateHuman(d) {
  return `${d.getUTCFullYear()} 年 ${d.getUTCMonth() + 1} 月 ${d.getUTCDate()} 日`;
}

function dateShort(d) {
  const p = (n) => String(n).padStart(2, '0');
  // 文章日期存的是 +08:00 本地时间，取 UTC 会差一天，这里用本地偏移重建
  const local = new Date(d.getTime() + 8 * 3600 * 1000);
  return `${local.getUTCFullYear()}-${p(local.getUTCMonth() + 1)}-${p(local.getUTCDate())}`;
}

function yearOf(d) {
  return new Date(d.getTime() + 8 * 3600 * 1000).getUTCFullYear();
}

function stripTagsAll(html) {
  return String(html)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html) {
  return String(html)
    .replace(/<pre[\s\S]*?<\/pre>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
}

// 中文按字计、英文按词计
function charCount(text) {
  const cjk = (text.match(/[\u3400-\u9fff\uf900-\ufaff]/g) || []).length;
  const latin = (text.replace(/[\u3400-\u9fff\uf900-\ufaff]/g, ' ').match(/[A-Za-z0-9_]+/g) || []).length;
  return cjk + latin;
}

function readingMinutes(count) {
  return Math.max(1, Math.round(count / 380));
}

function excerpt(text, n = 120) {
  const t = String(text || '').trim();
  if (t.length <= n) return t;
  return t.slice(0, n).replace(/[，。、；：\s]+$/, '') + '…';
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

module.exports = {
  esc,
  legacySlug,
  dateHuman,
  dateShort,
  yearOf,
  stripTags,
  stripTagsAll,
  charCount,
  readingMinutes,
  excerpt,
  pad2,
};
