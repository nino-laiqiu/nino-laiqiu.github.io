/* Site behaviour: search, copy buttons, toc spy, reading progress. */
(function () {
  'use strict';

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

  function search(posts, query, themeFilter) {
    var q = query.trim().toLowerCase();
    var terms = q.split(/\s+/).filter(Boolean);
    var scored = [];
    posts.forEach(function (p) {
      if (themeFilter && p.c !== themeFilter) return;
      var score = 0;
      if (q) {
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
        terms.forEach(function (term) {
          if (title === term) score += 120;
          if (title.indexOf(term) === 0) score += 60;
          if (title.indexOf(term) !== -1) score += 40;
          if (tags.indexOf(term) !== -1) score += 18;
          if (summary.indexOf(term) !== -1) score += 12;
          if (theme.indexOf(term) !== -1) score += 8;
          if (body.indexOf(term) !== -1) score += 4;
        });
      }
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

  function bindSearch(input, results, themesEl, opts) {
    if (!input || !results) return;
    var active = -1;
    var items = [];
    var activeTheme = '';
    var themeList = [];

    function syncUrl() {
      if (!opts || !opts.syncUrl) return;
      var params = new URLSearchParams(location.search);
      var q = input.value.trim();
      if (q) params.set('q', q);
      else params.delete('q');
      if (activeTheme) params.set('theme', activeTheme);
      else params.delete('theme');
      var qs = params.toString();
      history.replaceState(null, '', qs ? '?' + qs : location.pathname);
    }

    function renderThemes(posts) {
      if (!themesEl) return;
      var freq = {};
      posts.forEach(function (p) {
        if (p.c) freq[p.c] = (freq[p.c] || 0) + 1;
      });
      themeList = Object.keys(freq).sort(function (a, b) {
        return freq[b] - freq[a] || a.localeCompare(b);
      });
      var html =
        '<button type="button" class="st-chip' + (activeTheme === '' ? ' is-active' : '') + '" data-theme="">全部</button>' +
        themeList
          .map(function (t) {
            return '<button type="button" class="st-chip' + (activeTheme === t ? ' is-active' : '') + '" data-theme="' + escHtml(t) + '">' + escHtml(t) + '</button>';
          })
          .join('');
      themesEl.innerHTML = html;
      Array.prototype.forEach.call(themesEl.querySelectorAll('.st-chip'), function (chip) {
        chip.addEventListener('click', function () {
          var val = chip.getAttribute('data-theme') || '';
          if (activeTheme === val) return;
          activeTheme = val;
          renderThemes(posts);
          render();
          if (opts && opts.syncUrl) syncUrl();
        });
      });
    }

    function render() {
      active = -1;
      var query = input.value;
      if (!query.trim() && !activeTheme) {
        results.innerHTML = '';
        return;
      }
      loadIndex().then(function (posts) {
        if (themesEl && !themeList.length) renderThemes(posts);
        var terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
        var found = search(posts, query, activeTheme);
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
      render();
      if (opts && opts.syncUrl) syncUrl();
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

    function resetTheme() {
      activeTheme = '';
      themeList.length = 0;
      render();
      if (opts && opts.syncUrl) syncUrl();
    }
    function setTheme(theme) {
      activeTheme = theme || '';
      themeList.length = 0;
      render();
      if (opts && opts.syncUrl) syncUrl();
    }
    if (themesEl) {
      themesEl._api = { resetTheme: resetTheme, setTheme: setTheme };
    }
    render();
    return { resetTheme: resetTheme, setTheme: setTheme };
  }

  var dialog = document.getElementById('search-dialog');
  var dialogInput = document.getElementById('search-input');
  if (dialog && dialogInput) {
    var dialogThemes = document.getElementById('search-themes-dialog');
    bindSearch(dialogInput, document.getElementById('search-results'), dialogThemes);
    var openDialog = function () {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
        dialogInput.value = '';
        if (dialogThemes && dialogThemes._api) dialogThemes._api.resetTheme();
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
    var pageThemes = document.getElementById('search-themes-page');
    var params0 = new URLSearchParams(location.search);
    var q0 = params0.get('q');
    var th0 = params0.get('theme');
    if (q0) pageInput.value = q0;
    var binder = bindSearch(pageInput, document.getElementById('search-page-results'), pageThemes, { syncUrl: true });
    if (th0 && binder) binder.setTheme(th0);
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
      map[a.getAttribute('href').slice(1)] = a;
    });
    var heads = Array.prototype.slice.call(prose.querySelectorAll('h1[id],h2[id],h3[id]'));
    var spy = function () {
      var current = null;
      for (var i = 0; i < heads.length; i++) {
        if (heads[i].getBoundingClientRect().top <= 120) current = heads[i].id;
      }
      links.forEach(function (a) {
        a.classList.remove('is-active');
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
/* ---------------- liquid glass: specular follows the pointer ---------------- */
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var lensSel = '.site-header, .hero-nav, .post-aside, .pager, .search-panel, .toc-mobile';

  var header = document.querySelector('.site-header');
  if (header) {
    var stuck = function () {
      header.classList.toggle('is-stuck', window.scrollY > 6);
    };
    window.addEventListener('scroll', stuck, { passive: true });
    stuck();
  }

  if (!reduce) {
    var pending = null;
    var frame = 0;
    var paint = function () {
      frame = 0;
      if (!pending) return;
      var el = pending.el;
      var ev = pending.ev;
      pending = null;
      var r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      el.style.setProperty('--mx', (((ev.clientX - r.left) / r.width) * 100).toFixed(1) + '%');
      el.style.setProperty('--my', (((ev.clientY - r.top) / r.height) * 100).toFixed(1) + '%');
    };
    document.addEventListener(
      'pointermove',
      function (e) {
        var el = e.target.closest ? e.target.closest(lensSel) : null;
        if (!el) return;
        pending = { el: el, ev: e };
        if (!frame) frame = requestAnimationFrame(paint);
      },
      { passive: true }
    );
  }
/* ---------------- petals ---------------- */
  function petals() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (window.innerWidth < 720) return;
    var layer = document.createElement('div');
    layer.className = 'petals';
    layer.setAttribute('aria-hidden', 'true');
    var count = window.innerWidth > 1200 ? 14 : 9;
    for (var i = 0; i < count; i++) {
      var p = document.createElement('span');
      p.className = 'petal';
      var dur = 13 + Math.random() * 11;
      p.style.left = (Math.random() * 100).toFixed(2) + 'vw';
      p.style.width = p.style.height = (8 + Math.random() * 7).toFixed(1) + 'px';
      p.style.setProperty('--dur', dur.toFixed(1) + 's');
      p.style.setProperty('--delay', (-Math.random() * dur).toFixed(1) + 's');
      p.style.setProperty('--drift', (Math.random() * 90 - 30).toFixed(0) + 'px');
      p.style.opacity = (0.35 + Math.random() * 0.45).toFixed(2);
      layer.appendChild(p);
    }
    document.body.appendChild(layer);
  }

  function avatarTap() {
    var el = document.querySelector('.hero-avatar');
    if (!el) return;
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.addEventListener('click', function () {
      if (reduced) return;
      el.classList.remove('is-shaking');
      void el.offsetWidth;
      el.classList.add('is-shaking');
      el.classList.add('is-tapping');
      el.addEventListener('animationend', function () { el.classList.remove('is-shaking'); el.classList.remove('is-tapping'); }, { once: true });
      var bits = ['✦', '♥', '✧', '❤', '✿', '✦'];
      for (var b = 0; b < bits.length; b++) {
        var bit = document.createElement('span');
        bit.className = 'avatar-bit';
        bit.textContent = bits[b];
        bit.style.color = b % 2 ? '#f0448a' : '#3d8bff';
        var angle = (Math.PI * 2 * b) / bits.length - Math.PI / 2;
        var dist = 72 + Math.random() * 46;
        bit.style.setProperty('--tx', (Math.cos(angle) * dist).toFixed(0) + 'px');
        bit.style.setProperty('--ty', (Math.sin(angle) * dist).toFixed(0) + 'px');
        bit.style.animationDelay = (b * 26) + 'ms';
        el.appendChild(bit);
        (function (node) {
          window.setTimeout(function () { node.remove(); }, 1500);
        })(bit);
      }
      for (var i = 0; i < 3; i++) {
        var heart = document.createElement('span');
        heart.className = 'avatar-heart';
        heart.textContent = '♥';
        heart.style.setProperty('--dx', (Math.random() * 36 - 18).toFixed(0) + 'px');
        heart.style.animationDelay = (i * 90) + 'ms';
        heart.style.fontSize = (11 + Math.random() * 8).toFixed(0) + 'px';
        el.appendChild(heart);
        (function (node) {
          window.setTimeout(function () { node.remove(); }, 1400);
        })(heart);
      }
    });
  }

  function boot() {
    petals();
    avatarTap();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
/* hero scroll cue */
document.addEventListener('click', function (event) {
  var cue = event.target.closest ? event.target.closest('[data-scroll-next]') : null;
  if (!cue) return;
  var target = document.querySelector('.stats-strip');
  if (target) {
    var top = target.getBoundingClientRect().top + window.pageYOffset - 24;
    window.scrollTo({ top: top, behavior: 'smooth' });
  }
});
/* glass heart: play once per click */
(function () {
  var heart = document.querySelector('.hero-heart');
  if (!heart) return;
  var timer = null;
  var play = function () {
    heart.classList.remove('is-pop');
    void heart.offsetWidth;
    heart.classList.add('is-pop');
    if (timer) window.clearTimeout(timer);
    timer = window.setTimeout(function () {
      heart.classList.remove('is-pop');
    }, 1100);
  };
  heart.addEventListener('click', play);
  heart.addEventListener('keydown', function (event) {
    if (event.key === ' ' || event.key === 'Enter') {
      event.preventDefault();
      play();
    }
  });
})();
/* blue music notes trailing the pointer (pointer devices only) */
(function () {
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  if (reduce || coarse) return;

  var GLYPHS = ['♪', '♫', '♬', '♩'];
  var COLORS = ['#3d8bff', '#5c9dff', '#7ab6ff', '#4f8ef7'];
  var layer = document.createElement('div');
  layer.className = 'notes-layer';
  layer.setAttribute('aria-hidden', 'true');
  document.body.appendChild(layer);

  var lastX = null;
  var lastY = null;
  var pending = 0;

  function spawn(x, y) {
    if (layer.childElementCount > 26) return;
    var note = document.createElement('span');
    note.className = 'note-spark';
    note.textContent = GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
    var size = 12 + Math.random() * 8;
    note.style.left = x + 'px';
    note.style.top = y + 'px';
    note.style.fontSize = size.toFixed(1) + 'px';
    note.style.color = COLORS[Math.floor(Math.random() * COLORS.length)];
    note.style.setProperty('--dx', (Math.random() * 46 - 23).toFixed(1) + 'px');
    note.style.setProperty('--dy', (-58 - Math.random() * 34).toFixed(1) + 'px');
    note.style.setProperty('--rot', (Math.random() * 44 - 22).toFixed(0) + 'deg');
    note.style.animationDuration = (1 + Math.random() * 0.25).toFixed(2) + 's';
    layer.appendChild(note);
    note.addEventListener('animationend', function () {
      if (note.parentNode) note.parentNode.removeChild(note);
    });
  }

  window.addEventListener('pointermove', function (event) {
    if (event.pointerType === 'touch') return;
    var x = event.clientX;
    var y = event.clientY;
    if (lastX === null) { lastX = x; lastY = y; return; }
    var dist = Math.hypot(x - lastX, y - lastY);
    if (dist < 40) return;
    lastX = x;
    lastY = y;
    if (pending) return;
    pending = 1;
    window.requestAnimationFrame(function () {
      pending = 0;
      spawn(x, y);
    });
  }, { passive: true });
})();
/* first-visit intro video: once per session, skippable */
(function () {
  var html = document.documentElement;
  if (!html.classList.contains('intro-first')) return;
  var overlay = document.getElementById('intro');
  var video = document.getElementById('intro-video');
  var skip = overlay ? overlay.querySelector('[data-intro-skip]') : null;
  var playBtn = overlay ? overlay.querySelector('[data-intro-play]') : null;
  var finished = false;
  var timer = null;

  function finish() {
    if (finished) return;
    finished = true;
    if (timer) window.clearTimeout(timer);
    try { sessionStorage.setItem('intro-seen', '1'); } catch (e) {}
    if (overlay) overlay.classList.add('is-leaving');
    window.setTimeout(function () {
      if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
      html.classList.remove('intro-first');
      if (video) { try { video.pause(); } catch (e) {} }
    }, 820);
  }

  if (!video) { finish(); return; }
  video.addEventListener('ended', finish);
  video.addEventListener('error', finish);
  if (skip) skip.addEventListener('click', finish);
  document.addEventListener('keydown', function (event) {
    if (event.key === 'Escape') finish();
  });

  function start() {
    video.muted = false;
    var p = video.play();
    if (p && typeof p.then === 'function') {
      p.then(function () {
        if (overlay) overlay.classList.remove('is-blocked');
      }).catch(function () {
        if (overlay) overlay.classList.add('is-blocked');
      });
    }
  }

  if (playBtn) {
    playBtn.addEventListener('click', function (event) {
      event.stopPropagation();
      start();
    });
  }

  start();
  timer = window.setTimeout(finish, 12000);
})();




/* theme toggle */
(function () {
  var root = document.documentElement;
  var btn = document.querySelector('[data-theme-toggle]');
  if (!btn) return;

  function apply(dark, persist) {
    if (dark) root.setAttribute('data-theme', 'dark');
    else root.removeAttribute('data-theme');
    btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
    var tm = document.getElementById('theme-color');
    if (tm) tm.setAttribute('content', dark ? '#17111c' : '#ffffff');
    if (persist) {
      try { localStorage.setItem('theme', dark ? 'dark' : 'light'); } catch (e) {}
    }
  }

  apply(root.getAttribute('data-theme') === 'dark', false);

  btn.addEventListener('click', function () {
    apply(root.getAttribute('data-theme') !== 'dark', true);
  });
})();


/* keep giscus in sync with the theme toggle */
(function () {
  function giscusTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }
  function postToGiscus() {
    var frame = document.querySelector('iframe.giscus-frame');
    if (!frame || !frame.contentWindow) return;
    frame.contentWindow.postMessage({ giscus: { setConfig: { theme: giscusTheme() } } }, 'https://giscus.app');
  }
  function boot() {
    var host = document.querySelector('.giscus');
    if (!host) return;
    var frame = host.querySelector('iframe.giscus-frame');
    if (frame) postToGiscus();
    else setTimeout(boot, 400);
  }
  if (document.querySelector('.giscus')) {
    boot();
    var btn = document.querySelector('[data-theme-toggle]');
    if (btn) btn.addEventListener('click', function () { setTimeout(postToGiscus, 60); });
  }
  document.addEventListener('message', function (event) {
    if (event.origin !== 'https://giscus.app') return;
    if (event.data && event.data.giscus) postToGiscus();
  });
})();

/* hide the mascot while the comment area is on screen, so it never covers the form */
(function () {
  var doll = document.getElementById('live2d-widget');
  var comments = document.querySelector('.comments');
  if (!doll || !comments || !('IntersectionObserver' in window)) return;
  var io = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) {
      doll.classList.toggle('is-away', entry.isIntersecting && entry.intersectionRatio > 0.15);
    });
  }, { threshold: [0, 0.15, 0.4] });
  io.observe(comments);
})();
