// Light and dark theme. head.html applies a saved choice before the page paints.
(function () {
  var button = document.querySelector('.bl-theme');
  if (!button) return;
  var root = document.documentElement;
  var query = window.matchMedia('(prefers-color-scheme: dark)');
  function dark() { return root.dataset.theme ? root.dataset.theme === 'dark' : query.matches; }
  function sync() { button.setAttribute('aria-pressed', dark() ? 'true' : 'false'); }
  button.addEventListener('click', function () {
    root.dataset.theme = dark() ? 'light' : 'dark';
    try { localStorage.setItem('theme', root.dataset.theme); } catch (e) {}
    sync();
  });
  query.addEventListener('change', sync);
  sync();
})();

// Small-screen menu.
(function () {
  var button = document.querySelector('.bl-menu');
  var nav = document.getElementById('bl-nav');
  if (!button || !nav) return;
  button.addEventListener('click', function () {
    var open = nav.classList.toggle('is-open');
    button.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
})();

// Lab Members: each card opens that member's profile in a window on the same page.
// The window is a <dialog> in the page; its id is also its address (/people/#name).
(function () {
  var dialogs = document.querySelectorAll('dialog.bl-person');
  if (!dialogs.length || typeof HTMLDialogElement !== 'function') return;
  document.documentElement.classList.add('bl-dialogs');

  function find(id) {
    var d = id && document.getElementById(id);
    return d && d.classList.contains('bl-person') ? d : null;
  }
  function open(d) {
    if (d.open) return;
    for (var i = 0; i < dialogs.length; i++) if (dialogs[i].open) dialogs[i].close();
    d.showModal();
    d.scrollTop = 0;
    if (location.hash !== '#' + d.id) history.replaceState(null, '', '#' + d.id);
  }
  function fromHash() {
    var d = find(decodeURIComponent(location.hash.slice(1)));
    if (d) open(d);
  }

  var cards = document.querySelectorAll('[data-member]');
  for (var i = 0; i < cards.length; i++) {
    cards[i].addEventListener('click', function (e) {
      // A middle click or a click with a modifier key opens a new tab as usual.
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var d = find(this.getAttribute('data-member'));
      if (!d) return;
      e.preventDefault();
      open(d);
    });
  }

  for (var j = 0; j < dialogs.length; j++) {
    (function (d) {
      var card = document.querySelector('[data-member="' + d.id + '"]');
      // Close on a click outside the window, but not when a text selection
      // started inside it ends outside.
      var downOnBackdrop = false;
      d.addEventListener('mousedown', function (e) { downOnBackdrop = e.target === d; });
      d.addEventListener('click', function (e) {
        if (e.target === d && downOnBackdrop) d.close();
      });
      d.addEventListener('close', function () {
        if (location.hash === '#' + d.id) history.replaceState(null, '', location.pathname + location.search);
        if (card) card.focus();
      });
    })(dialogs[j]);
  }

  window.addEventListener('hashchange', fromHash);
  fromHash();
})();
