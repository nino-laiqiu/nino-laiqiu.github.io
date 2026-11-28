/* Live2D companion — Paimon (Cubism 3 / moc3), rendered with pixi-live2d-display.
   Assets are self-hosted under /assets/live2dw/. Hidden on small screens, in print,
   and when the visitor prefers reduced motion.
   Voice lines play only after a real user gesture (browser autoplay policy). */
(function (global) {
  'use strict';

  var ROOT = '/assets/live2dw/models/paimeng/';
  var MODEL_URL = ROOT + 'model.json';
  var SOUNDS_URL = ROOT + 'sounds.json';
  var WIDTH = 210;
  var HEIGHT = 380;

  var sounds = null;
  var current = null;

  function prefersReduced() {
    return global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function soundFor(group, index) {
    var list = sounds && sounds[group];
    if (!list || !list[index] || !list[index].file) return null;
    return list[index];
  }

  function playVoice(entry) {
    if (!entry) return;
    var audio = new Audio(ROOT + entry.file);
    audio.volume = 0.85;
    var fire = function () {
      var p = audio.play();
      if (p && p.catch) p.catch(function () {});
    };
    if (entry.delay) global.setTimeout(fire, entry.delay);
    else fire();
    current = audio;
  }

  function makeContainer() {
    var box = document.createElement('div');
    box.id = 'live2d-widget';
    box.setAttribute('aria-hidden', 'true');
    document.body.appendChild(box);
    return box;
  }

  var LINES = [
    '诶嘿，今天也要记笔记哦~',
    '派蒙，参上！',
    '这段代码…你看懂了吗？我不太懂。',
    '肚子饿了，看完这篇就去吃饭吧。',
    '点我一下，我给你说句话？',
    '旅行者，这里的内容好硬核…'
  ];
  var bubble = null;
  var lineIndex = 0;

  function makeBubble(box) {
    bubble = document.createElement('div');
    bubble.className = 'l2d-bubble';
    bubble.setAttribute('role', 'status');
    bubble.textContent = LINES[0];
    bubble.addEventListener('click', function () {
      lineIndex = (lineIndex + 1) % LINES.length;
      bubble.textContent = LINES[lineIndex];
    });
    box.appendChild(bubble);
    global.setTimeout(function () {
      if (bubble) bubble.classList.add('is-on');
      global.setTimeout(function () {
        if (bubble) bubble.classList.remove('is-on');
      }, 6000);
    }, 1400);
  }
  function pickMotion(model, group) {
    try {
      var defs = model.internalModel.motionManager.definitions[group];
      if (!defs || !defs.length) return null;
      var index = Math.floor(Math.random() * defs.length);
      model.motion(group, index);
      return { group: group, index: index };
    } catch (e) {
      return null;
    }
  }

  function react(model) {
    var picked = pickMotion(model, 'Tap') || pickMotion(model, 'Shake') || pickMotion(model, 'Tap头部');
    if (picked) playVoice(soundFor(picked.group, picked.index));
  }

  function start(box) {
    if (!global.PIXI || !global.PIXI.live2d) return;

    fetch(SOUNDS_URL)
      .then(function (res) {
        return res.ok ? res.json() : null;
      })
      .then(function (data) {
        sounds = data;
      })
      .catch(function () {
        sounds = null;
      });

    var app = new global.PIXI.Application({
      width: WIDTH,
      height: HEIGHT,
      backgroundAlpha: 0,
      antialias: true,
      autoStart: true,
      resolution: Math.min(global.devicePixelRatio || 1, 2),
      autoDensity: true,
    });
    box.appendChild(app.view);

    global.PIXI.live2d.Live2DModel.from(MODEL_URL, { autoInteract: false })
      .then(function (model) {
        app.stage.addChild(model);
        box.__model = model;
        makeBubble(box);

        var scale = Math.min(WIDTH / model.width, HEIGHT / model.height);
        model.scale.set(scale);
        model.anchor.set(0.5, 1);
        model.x = WIDTH / 2;
        model.y = HEIGHT;

        // Paimon's hit areas point at art meshes that do not resolve in this
        // runtime, so the reactions are driven by plain pointer events.
        app.view.style.cursor = 'pointer';
        app.view.addEventListener('pointerdown', function (event) {
          // She overlaps the last column of list pages: if a link or button
          // sits underneath, let the click through instead of swallowing it.
          var view = app.view;
          var prev = view.style.pointerEvents;
          view.style.pointerEvents = 'none';
          var under = document.elementFromPoint(event.clientX, event.clientY);
          view.style.pointerEvents = prev;
          var target = under && under.closest ? under.closest('a, button') : null;
          if (target) {
            target.click();
            return;
          }
          react(model);
        });

        // First motion on load stays silent: autoplay with sound is blocked
        // before any user gesture.
        pickMotion(model, 'Start');
      })
      .catch(function () {
        box.remove();
      });
  }

  function boot() {
    if (prefersReduced()) return;
    if (global.innerWidth < 900) return;
    start(makeContainer());
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window);

