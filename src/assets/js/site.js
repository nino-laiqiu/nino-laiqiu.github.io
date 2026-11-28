/* Site behaviour: theme, search, copy buttons, toc spy, reading progress. */
(function () {
  'use strict';

  var root = document.documentElement;

  /* ---------------- theme ---------------- */
  function currentTheme() {
    return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }
  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    try {
      localStorage.setItem('theme', theme);
    } catch (e) {}
    var meta = document.querySelector('meta[name="theme-color"]:not([media])');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#101113' : '#f8f6f1');
  }
  document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      applyTheme(currentTheme() === 'dark' ? 'light' : 'dark');
    });
  });

  /* ---------------- helpers ---------------- */
  function escHtml(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function escRe(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }
  function highlight(text, terms) {
    var out = escHtml(text);
    if (!terms.length) return out;
    var re = new RegExp('(' + terms.map(escRe).join('|') + ')', 'gi');
    return out.replace(re, '<mark>$1</mark>');
  }

  /* ---------------- search ---------------- */
  var indexPromise = null;
  function loadIndex() {
    if (!indexPromise) {
      indexPromise = fetch('/search-index.json')
        .then(function (r) {
          if (!r.ok) throw new Error('index missing');
          return r.json();
        })
        .catch(function () {
          indexPromise = null;
          return [];
        });
    }
    return indexPromise;
  }

  function search(posts, query) {
    var q = query.trim().toLowerCase();
    if (!q) return [];
    var terms = q.split(/\s+/).filter(Boolean);
    var scored = [];
    posts.forEach(function (p) {
      var title = (p.t || '').toLowerCase();
      var tags = (p.g || []).join(' ').toLowerCase();
      var theme = (p.c || '').toLowerCase();
      var summary = (p.s || '').toLowerCase();
      var body = (p.x || '').toLowerCase();
      var haystack = [title, tags, theme, summary, body].join(' ');
      var ok = terms.every(function (term) {
        return haystack.indexOf(term) !== -1;
      });
      if (!ok) return;
      var score = 0;
      terms.forEach(function (term) {
        if (title === term) score += 120;
        if (title.indexOf(term) === 0) score += 60;
        if (title.indexOf(term) !== -1) score += 40;
        if (tags.indexOf(term) !== -1) score += 18;
        if (summary.indexOf(term) !== -1) score += 12;
        if (theme.indexOf(term) !== -1) score += 8;
        if (body.indexOf(term) !== -1) score += 4;
      });
      scored.push({ p: p, score: score });
    });
    scored.sort(function (a, b) {
      return b.score - a.score || (a.p.d < b.p.d ? 1 : -1);
    });
    return scored.slice(0, 12).map(function (s) {
      return s.p;
    });
  }

  function snippet(post, terms) {
    var base = post.s || post.x || '';
    var lower = base.toLowerCase();
    var at = -1;
    terms.forEach(function (t) {
      var i = lower.indexOf(t);
      if (i !== -1 && (at === -1 || i < at)) at = i;
    });
    if (at > 40) base = '…' + base.slice(at - 24);
    return base;
  }

  function bindSearch(input, results) {
    if (!input || !results) return;
    var active = -1;
    var items = [];

    function render(query) {
      active = -1;
      if (!query.trim()) {
        results.innerHTML = '';
        return;
      }
      loadIndex().then(function (posts) {
        var terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
        var found = search(posts, query);
        if (!found.length) {
          results.innerHTML = '<p class="res-empty">没有找到匹配的文章</p>';
          items = [];
          return;
        }
        results.innerHTML = found
          .map(function (p, i) {
            return (
              '<a class="res-item" data-i="' + i + '" href="' + p.u + '">' +
              '<span class="res-title"><span class="res-theme">' + escHtml(p.c || '') + '</span>' + highlight(p.t, terms) + '</span>' +
              '<span class="res-snip">' + highlight(snippet(p, terms), terms) + '</span>' +
              '</a>'
            );
          })
          .join('');
        items = Array.prototype.slice.call(results.querySelectorAll('.res-item'));
      });
    }

    function setActive(i) {
      if (!items.length) return;
      items.forEach(function (el) {
        el.classList.remove('is-active');
      });
      active = (i + items.length) % items.length;
      items[active].classList.add('is-active');
      var el = items[active];
      if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    }

    input.addEventListener('input', function () {
      render(input.value);
    });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActive(active + 1);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActive(active - 1);
      } else if (e.key === 'Enter' && active >= 0 && items[active]) {
        e.preventDefault();
        window.location.href = items[active].getAttribute('href');
      }
    });
  }

  var dialog = document.getElementById('search-dialog');
  var dialogInput = document.getElementById('search-input');
  if (dialog && dialogInput) {
    bindSearch(dialogInput, document.getElementById('search-results'));
    var openDialog = function () {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
        dialogInput.value = '';
        setTimeout(function () {
          dialogInput.focus();
        }, 20);
      } else {
        window.location.href = '/search/';
      }
    };
    document.querySelectorAll('[data-search-open]').forEach(function (btn) {
      btn.addEventListener('click', openDialog);
    });
    document.querySelectorAll('[data-search-close]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        dialog.close();
      });
    });
    dialog.addEventListener('click', function (e) {
      if (e.target === dialog) dialog.close();
    });
    document.addEventListener('keydown', function (e) {
      var tag = (e.target && e.target.tagName) || '';
      var typing = tag === 'INPUT' || tag === 'TEXTAREA' || (e.target && e.target.isContentEditable);
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        openDialog();
      } else if (e.key === '/' && !typing && !dialog.open) {
        e.preventDefault();
        openDialog();
      }
    });
  }

  var pageInput = document.getElementById('search-page-input');
  if (pageInput) {
    bindSearch(pageInput, document.getElementById('search-page-results'));
    var params = new URLSearchParams(location.search);
    var q = params.get('q');
    if (q) {
      pageInput.value = q;
      pageInput.dispatchEvent(new Event('input'));
    }
    pageInput.focus();
  }

  /* ---------------- code copy ---------------- */
  document.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('.copy') : null;
    if (!btn) return;
    var code = btn.closest('.code');
    if (!code) return;
    var text = code.querySelector('pre code');
    if (!text) return;
    var payload = text.innerText;
    var done = function () {
      btn.textContent = '已复制';
      btn.classList.add('is-done');
      setTimeout(function () {
        btn.textContent = '复制';
        btn.classList.remove('is-done');
      }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(payload).then(done, function () {});
    } else {
      var ta = document.createElement('textarea');
      ta.value = payload;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
        done();
      } catch (err) {}
      document.body.removeChild(ta);
    }
  });

  /* ---------------- toc spy ---------------- */
  var toc = document.getElementById('toc');
  var prose = document.getElementById('prose');
  if (toc && prose) {
    var links = Array.prototype.slice.call(toc.querySelectorAll('a'));
    var map = {};
    links.forEach(function (a) {
      var id = a.getAttribute('href').slice(1);
      map[id] = a.parentNode;
    });
    var heads = Array.prototype.slice.call(prose.querySelectorAll('h1[id],h2[id],h3[id]'));
    var spy = function () {
      var current = null;
      for (var i = 0; i < heads.length; i++) {
        if (heads[i].getBoundingClientRect().top <= 120) current = heads[i].id;
      }
      links.forEach(function (a) {
        a.parentNode.classList.remove('is-active');
      });
      if (current && map[current]) map[current].classList.add('is-active');
    };
    var ticking = false;
    window.addEventListener(
      'scroll',
      function () {
        if (ticking) return;
        ticking = true;
        requestAnimationFrame(function () {
          spy();
          ticking = false;
        });
      },
      { passive: true }
    );
    spy();
  }

  /* ---------------- reading progress ---------------- */
  var bar = document.getElementById('read-progress-bar');
  if (bar) {
    var update = function () {
      var h = document.documentElement;
      var max = h.scrollHeight - h.clientHeight;
      bar.style.width = (max > 0 ? Math.min(100, (h.scrollTop / max) * 100) : 0) + '%';
    };
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    update();
  }
})();
