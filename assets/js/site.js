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
