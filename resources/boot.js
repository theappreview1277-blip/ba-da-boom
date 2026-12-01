// Runs before the page is drawn (index.html): the light or dark look the app last used, so the
// splash and the first frame are drawn in it, and the splash goes away even if start-up stalls.
(function () {
  var look = null;
  try {
    look = localStorage.getItem('bdb-theme');
  } catch (e) {}
  if (look !== 'light' && look !== 'dark') look = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  document.documentElement.dataset.theme = look;
  setTimeout(function () {
    var s = document.getElementById('splash');
    if (s) s.remove();
  }, 20000);
})();
