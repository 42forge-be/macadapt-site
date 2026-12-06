// A working model of the MacAdapt switcher on a pretend desktop.
// It follows the app's own rules: hold the modifier and tap to move through
// a snapshot of the windows, let go to switch, Esc to cancel, and a single
// quick tap flips to the previous window without showing anything.
(function () {
  'use strict';

  var stage = document.querySelector('[data-stage]');
  if (!stage) return;

  var desk = stage.querySelector('.desk');
  var hud = stage.querySelector('.hud');
  var gridEl = hud.querySelector('.hud-grid');
  var selEl = hud.querySelector('.hud-sel');
  var footApp = hud.querySelector('.hud-app');
  var footTitle = hud.querySelector('.hud-title');
  var statusEl = document.querySelector('[data-status]');
  var hintEl = document.querySelector('[data-hint]');
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  var APPS = {
    tables: { name: 'Tables', color: '#2E8B57', letter: 'T' },
    web: { name: 'Web', color: '#2B6CB0', letter: 'W' },
    mail: { name: 'Mail', color: '#C2553D', letter: 'M' },
    chat: { name: 'Chat', color: '#7A4FB5', letter: 'C' },
    notes: { name: 'Notes', color: '#B7791F', letter: 'N' }
  };

  // Sizes are in desktop pixels; "wide" and "narrow" are the two desk layouts.
  var WINDOWS = [
    { id: 'budget', app: 'tables', title: 'Budget 2027', kind: 'table', w: 470, h: 310, wide: [384, 176], narrow: [150, 150] },
    { id: 'trains', app: 'web', title: 'Trains from Brussels to Ghent', kind: 'web', tint: '#E3C46A', w: 520, h: 340, wide: [70, 58], narrow: [16, 44] },
    { id: 'inbox', app: 'mail', title: 'Inbox', kind: 'mail', w: 400, h: 320, wide: [770, 54], narrow: [24, 330] },
    { id: 'chat', app: 'chat', title: 'Team chat', kind: 'chat', w: 280, h: 380, wide: [892, 216], narrow: [344, 250] },
    { id: 'weather', app: 'web', title: 'Weather this weekend', kind: 'web', tint: '#8EC1E0', w: 480, h: 300, wide: [150, 296], narrow: [110, 420] },
    { id: 'letter', app: 'notes', title: 'Letter to the landlord', kind: 'doc', w: 360, h: 440, wide: [600, 110], narrow: [140, 200] }
  ];
  var DESIGN = { wide: [1200, 680], narrow: [640, 800] };

  var byId = {};
  WINDOWS.forEach(function (w) { byId[w.id] = w; });

  // Front to back, then the windows sitting in the Dock.
  var order = ['budget', 'trains', 'inbox', 'chat', 'weather'];
  var minimized = ['letter'];

  var mode = 'wide';
  var lastWidth = 0;
  var winEls = {};
  var menuFront, dockSlots;
  var session = null;
  var rows = [];
  var cards = [];

  function el(tag, cls, html) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (html) node.innerHTML = html;
    return node;
  }

  function repeat(html, times) {
    return new Array(times + 1).join(html);
  }

  function bodyHTML(w) {
    switch (w.kind) {
      case 'web':
        return '<div class="c-url"></div><div class="c-pic" style="background:' + w.tint + '"></div><div class="c-lines"></div>';
      case 'table':
        return '<div class="c-table"></div>';
      case 'mail':
        return repeat('<div class="c-mail"><i></i><span></span></div>', 7);
      case 'chat':
        return '<div class="c-bub"></div><div class="c-bub me"></div><div class="c-bub tall"></div><div class="c-bub me"></div><div class="c-bub"></div><div class="c-bub me tall"></div>';
      default:
        return '<div class="c-page"><div class="c-lines"></div></div>';
    }
  }

  function makeWindow(w) {
    var node = el('div', 'win');
    node.style.width = w.w + 'px';
    node.style.height = w.h + 'px';
    node.innerHTML =
      '<div class="win-bar"><span class="lights"><i></i><i></i><i></i></span><span></span></div>' +
      '<div class="win-body">' + bodyHTML(w) + '</div>';
    node.querySelector('.win-bar span:last-child').textContent = w.title;
    return node;
  }

  // A small copy of a window: same height for all, the window's own shape,
  // cropped from the top-left when the shape is too extreme.
  function makeThumb(w, height) {
    var width = Math.round(Math.min(Math.max(w.w / w.h * height, height * 0.85), height * 1.9));
    var box = el('div', 'thumb');
    box.style.width = width + 'px';
    box.style.height = height + 'px';
    var copy = makeWindow(w);
    copy.classList.add('is-front');
    copy.style.transform = 'scale(' + Math.max(width / w.w, height / w.h) + ')';
    box.appendChild(copy);
    return { node: box, width: width };
  }

  function glyph(appId) {
    var app = APPS[appId];
    var node = el('span', 'glyph');
    node.style.background = app.color;
    node.textContent = app.letter;
    return node;
  }

  function buildDesk() {
    var bar = el('div', 'menubar',
      '<b></b><span>File</span><span>Edit</span><span>View</span><span>Window</span>' +
      '<span class="mb-right"><span class="mark-glyph"><i></i><i></i></span><span>9:41</span></span>');
    menuFront = bar.querySelector('b');
    desk.appendChild(bar);

    WINDOWS.forEach(function (w) {
      var node = makeWindow(w);
      winEls[w.id] = node;
      desk.appendChild(node);
    });

    var dock = el('div', 'dock');
    Object.keys(APPS).forEach(function (id) {
      var icon = el('span', 'app');
      icon.style.background = APPS[id].color;
      icon.textContent = APPS[id].letter;
      dock.appendChild(icon);
    });
    dock.appendChild(el('span', 'sep'));
    dockSlots = el('span', 'slots');
    dockSlots.style.display = 'flex';
    dockSlots.style.gap = '8px';
    dock.appendChild(dockSlots);
    desk.appendChild(dock);
  }

  function place() {
    WINDOWS.forEach(function (w) {
      var node = winEls[w.id];
      var index = order.indexOf(w.id);
      node.style.display = index < 0 ? 'none' : '';
      node.style.left = w[mode][0] + 'px';
      node.style.top = w[mode][1] + 'px';
      node.style.zIndex = String(order.length - index);
      node.classList.toggle('is-front', index === 0);
    });
    menuFront.textContent = APPS[byId[order[0]].app].name;

    dockSlots.textContent = '';
    if (!minimized.length) dockSlots.appendChild(el('span', 'empty'));
    minimized.forEach(function (id) {
      dockSlots.appendChild(makeThumb(byId[id], 40).node);
    });
  }

  function layout() {
    var width = stage.clientWidth;
    if (!width || width === lastWidth) return;
    lastWidth = width;
    mode = width >= 720 ? 'wide' : 'narrow';
    var design = DESIGN[mode];
    var scale = width / design[0];
    desk.style.width = design[0] + 'px';
    desk.style.height = design[1] + 'px';
    desk.style.transform = 'scale(' + scale + ')';
    stage.style.height = Math.round(design[1] * scale) + 'px';
    place();
    if (session && session.shown) renderHud();
  }

  function say(text) {
    if (statusEl) statusEl.textContent = text;
  }

  function describe(id) {
    return byId[id].title + ', ' + APPS[byId[id].app].name;
  }

  // ---- The switcher ----

  var CARD_PAD = 8, GAP = 2, LABEL = 26, FOOT = 44, GRID_PAD = 24;

  function pack(cells, limit) {
    var out = [], row = [], width = 0;
    cells.forEach(function (cell, index) {
      var needed = row.length ? width + GAP + cell : cell;
      if (row.length && needed > limit) {
        out.push(row);
        row = [index];
        width = cell;
      } else {
        row.push(index);
        width = needed;
      }
    });
    if (row.length) out.push(row);
    return out;
  }

  // Largest picture height that fits the stage, then rows evened out so the
  // last one isn't left with a single straggler.
  function gridLayout(items) {
    var maxRow = stage.clientWidth - 16 - GRID_PAD;
    var maxGrid = stage.clientHeight * 0.92 - FOOT - 20;
    var heights = [124, 108, 92, 78, 66, 56, 48];
    var chosen = null;
    for (var i = 0; i < heights.length; i++) {
      var height = heights[i];
      var cells = items.map(function (w) {
        return Math.round(Math.min(Math.max(w.w / w.h * height, height * 0.85), height * 1.9)) + CARD_PAD * 2;
      });
      var packed = pack(cells, maxRow);
      var total = packed.length * (CARD_PAD * 2 + height + LABEL) + (packed.length - 1) * GAP;
      chosen = { height: height, cells: cells, rows: packed };
      if (total <= maxGrid) break;
    }
    var low = Math.max.apply(null, chosen.cells), high = maxRow;
    for (var n = 0; n < 14 && high - low > 1; n++) {
      var middle = (low + high) / 2;
      var attempt = pack(chosen.cells, middle);
      if (attempt.length <= chosen.rows.length) {
        chosen.rows = attempt;
        high = middle;
      } else {
        low = middle;
      }
    }
    return chosen;
  }

  function renderHud() {
    var items = session.list.map(function (id) { return byId[id]; });
    var plan = gridLayout(items);
    rows = plan.rows;
    cards = [];

    Array.prototype.slice.call(gridEl.querySelectorAll('.hud-row')).forEach(function (row) { row.remove(); });

    rows.forEach(function (row) {
      var rowEl = el('div', 'hud-row');
      row.forEach(function (index) {
        var w = items[index];
        var card = el('button', 'card');
        card.type = 'button';
        card.tabIndex = -1;
        card.setAttribute('aria-label', 'Switch to ' + describe(w.id));
        var thumb = makeThumb(w, plan.height);
        if (minimized.indexOf(w.id) >= 0) {
          // Too narrow for the word: show the minimize button's own sign instead.
          var small = thumb.width < 76;
          var badge = el('span', small ? 'badge tiny' : 'badge', small ? '&minus;' : 'Minimized');
          if (small) badge.title = 'Minimized';
          thumb.node.appendChild(badge);
        }
        card.appendChild(thumb.node);
        var label = el('span', 'card-label');
        label.style.width = thumb.width + 'px';
        label.appendChild(glyph(w.app));
        var text = el('span');
        text.textContent = w.title;
        label.appendChild(text);
        card.appendChild(label);
        card.addEventListener('click', function () {
          if (!session) return;
          session.selected = index;
          end(true);
        });
        cards[index] = card;
        rowEl.appendChild(card);
      });
      gridEl.appendChild(rowEl);
    });

    selEl.classList.add('still');
    updateSelection();
    // Read a layout value so the highlight starts in place instead of sliding in.
    void selEl.offsetWidth;
    selEl.classList.remove('still');
  }

  function updateSelection() {
    var card = cards[session.selected];
    if (!card) return;
    cards.forEach(function (c, i) { c.classList.toggle('is-sel', i === session.selected); });
    selEl.style.width = card.offsetWidth + 'px';
    selEl.style.height = card.offsetHeight + 'px';
    selEl.style.transform = 'translate(' + card.offsetLeft + 'px,' + card.offsetTop + 'px)';

    var w = byId[session.list[session.selected]];
    footApp.textContent = '';
    footApp.appendChild(glyph(w.app));
    footApp.appendChild(document.createTextNode(' ' + APPS[w.app].name));
    footTitle.textContent = w.title;
  }

  function show() {
    if (!session || session.shown) return;
    clearTimeout(session.showTimer);
    session.shown = true;
    hud.hidden = false;
    renderHud();
  }

  function step(backwards, showNow) {
    if (!session) {
      session = { list: order.concat(minimized), selected: 0, presses: 0, shown: false, showTimer: null, autoTimer: null };
    }
    var count = session.list.length;
    session.selected = (session.selected + (backwards ? -1 : 1) + count) % count;
    session.presses += 1;
    if (session.shown) updateSelection();
    else if (showNow || session.presses >= 2) show();
    else if (!session.showTimer) session.showTimer = setTimeout(show, 180);
  }

  function move(direction) {
    if (!session || !session.shown) return;
    var count = session.list.length;
    var current = session.selected;
    var target = current;
    if (direction === 'left') target = (current - 1 + count) % count;
    else if (direction === 'right') target = (current + 1) % count;
    else if (rows.length > 1) {
      var rowIndex = 0;
      rows.forEach(function (row, i) { if (row.indexOf(current) >= 0) rowIndex = i; });
      var next = (rowIndex + (direction === 'down' ? 1 : -1) + rows.length) % rows.length;
      var centre = function (i) {
        var box = cards[i].getBoundingClientRect();
        return box.left + box.width / 2;
      };
      var x = centre(current);
      target = rows[next].reduce(function (best, i) {
        return Math.abs(centre(i) - x) < Math.abs(centre(best) - x) ? i : best;
      });
    }
    session.selected = target;
    updateSelection();
  }

  function end(commit) {
    if (!session) return;
    clearTimeout(session.showTimer);
    clearTimeout(session.autoTimer);
    var id = session.list[session.selected];
    session = null;
    hud.hidden = true;
    if (commit) focusWindow(id);
  }

  function focusWindow(id) {
    var docked = minimized.indexOf(id);
    if (docked >= 0) minimized.splice(docked, 1);
    order = [id].concat(order.filter(function (other) { return other !== id; }));
    place();
    if (docked >= 0 && !reduceMotion.matches) {
      var node = winEls[id];
      node.classList.remove('pop');
      void node.offsetWidth;
      node.classList.add('pop');
    }
    say('In front: ' + describe(id) + (docked >= 0 ? '. It came back from the Dock.' : '.'));
  }

  function bringIntoView() {
    var box = stage.getBoundingClientRect();
    var viewport = window.innerHeight || document.documentElement.clientHeight;
    if (box.top < 0 || box.bottom > viewport) {
      stage.scrollIntoView({ block: 'center', behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    }
  }

  // ---- Input ----

  var ARROWS = { ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' };

  document.addEventListener('keydown', function (event) {
    if (event.key === 'Tab' && event.altKey && !event.metaKey && !event.ctrlKey) {
      event.preventDefault();
      if (session && session.byButton) end(false);
      step(event.shiftKey, false);
      bringIntoView();
      return;
    }
    if (!session) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      end(false);
      say('Cancelled. Nothing moved.');
    } else if (ARROWS[event.key]) {
      event.preventDefault();
      move(ARROWS[event.key]);
    }
  });

  document.addEventListener('keyup', function (event) {
    if (event.key === 'Alt' && session && !session.byButton) end(true);
  });

  window.addEventListener('blur', function () { end(false); });

  // On-screen keys, for touch screens and for computers where the system
  // keeps Alt+Tab for itself. With nothing to hold down, stopping for a
  // moment counts as letting go.
  Array.prototype.slice.call(document.querySelectorAll('[data-step]')).forEach(function (button) {
    button.addEventListener('click', function () {
      step(button.getAttribute('data-step') === 'back', true);
      session.byButton = true;
      clearTimeout(session.autoTimer);
      session.autoTimer = setTimeout(function () { end(true); }, 1400);
    });
  });

  function setHint() {
    if (!hintEl) return;
    var touch = window.matchMedia('(pointer: coarse)').matches;
    var mac = /Mac/.test(navigator.platform || '') || /Macintosh/.test(navigator.userAgent || '');
    if (touch) {
      hintEl.textContent = 'Tap the keys to step through the windows, or tap a window to pick it. It switches when you stop.';
    } else if (mac) {
      hintEl.innerHTML = 'Try it here: hold <kbd>⌥</kbd> and tap <kbd>Tab</kbd>, then let go. <kbd>⇧</kbd> goes back, the arrow keys move around, <kbd>esc</kbd> cancels.';
    } else {
      hintEl.textContent = 'On this computer Alt+Tab belongs to the system, so use the keys on the right. It switches when you stop.';
    }
  }

  buildDesk();
  layout();
  setHint();
  say('In front: ' + describe(order[0]) + '. One window is minimized in the Dock.');

  if ('ResizeObserver' in window) new ResizeObserver(layout).observe(stage);
  else window.addEventListener('resize', layout);
})();
