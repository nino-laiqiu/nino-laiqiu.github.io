/* Deferred Live2D bootstrap — keeps Paimon completely off the critical path.
   Nothing loads below 900px wide or with prefers-reduced-motion; otherwise the
   four runtime scripts are injected strictly in order after the window has
   settled (requestIdleCallback, fallback 1.5s timeout after load). First user
   interaction (pointer/touch/scroll) cancels the wait and loads immediately. */
(function () {
  'use strict';

  var FILES = [
    '/assets/live2dw/v1/live2dcubismcore.min.js',
    '/assets/live2dw/v1/pixi.min.js',
    '/assets/live2dw/v1/cubism4.min.js',
    '/assets/js/live2d.js'
  ];
  var done = false;
  var timer = null;

  function shouldSkip() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
    if (window.innerWidth < 900) return true;
    return false;
  }

  function load() {
    if (done || shouldSkip()) return;
    done = true;
    if (timer) { clearTimeout(timer); timer = null; }
    clearTimeout(safety);
    FILES.forEach(function (src) {
      var s = document.createElement('script');
      s.src = src;
      s.async = false; // dynamic scripts without async execute in document order
      document.body.appendChild(s);
    });
  }

  if (shouldSkip()) return;

  function schedule() {
    if (done) return;
    if ('requestIdleCallback' in window) {
      requestIdleCallback(function () { timer = setTimeout(load, 1500); }, { timeout: 3000 });
    } else {
      timer = setTimeout(load, 1500);
    }
  }

  /* Trigger on DOMContentLoaded (never blocked by external async resources such
     as busuanzi), or right away if the DOM is already parsed. */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', schedule, { once: true });
  } else {
    schedule();
  }

  /* absolute fallback: even if idle/ready events misbehave, load eventually */
  var safety = setTimeout(function () { load(); }, 6000);

  /* bail-out: first interaction loads immediately */
  var kick = function () {
    window.removeEventListener('pointerdown', kick);
    window.removeEventListener('touchstart', kick, { passive: true });
    window.removeEventListener('scroll', onScroll, { capture: true });
    load();
  };
  function onScroll() { kick(); }
  window.addEventListener('pointerdown', kick, { passive: true });
  window.addEventListener('touchstart', kick, { passive: true });
  window.addEventListener('scroll', onScroll, { capture: true, passive: true });
})();