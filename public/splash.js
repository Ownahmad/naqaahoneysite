// Counts the home page's opening screen (#splash in index.html) from 0 to 100%.
// It follows what is really loading: the app, the first backdrop, the fonts and the 3D jars.
(function () {
  var splash = document.getElementById('splash');
  if (!splash) return;
  if (location.pathname !== '/') { splash.remove(); return; } // orders, dashboard and 'not found' open directly
  var bar = splash.querySelector('i'), label = splash.querySelector('b');
  var MIN = 600, MAX = 4000; // ms: the count covers the loading until every jar is there, but never much longer than this
  // Start on the 3D turntable's files now instead of after the app has run (the list is filled in by the build).
  (splash.getAttribute('data-warm') || '').split(' ').forEach(function (url) {
    if (!url) return;
    var link = document.createElement('link'), js = /\.js$/.test(url);
    link.rel = js ? 'modulepreload' : 'preload';
    if (!js) link.as = /\.json$/.test(url) ? 'fetch' : 'image';
    link.crossOrigin = 'anonymous';
    if (/lite\/(?!sidr)/.test(url)) link.fetchPriority = 'low'; // the jars behind the first one
    link.href = url;
    document.head.appendChild(link);
  });
  var start = performance.now(), last = start, shown = 0, loaded = 0, waiting = {};
  function part(name, weight) { waiting[name] = weight; }
  function done(name) { if (waiting[name]) { loaded += waiting[name]; delete waiting[name]; } }
  part('app', 35); part('backdrop', 20); part('fonts', 10); part('jar', 35);

  window.addEventListener('naqaa:jar-ready', function () { done('app'); done('jar'); }, { once: true });
  document.addEventListener('load', function (event) {
    var el = event.target;
    if (el.classList && el.classList.contains('hb-real')) { done('app'); done('backdrop'); }
  }, true);
  window.addEventListener('load', function () {
    if (document.fonts) document.fonts.ready.then(function () { done('fonts'); }); else done('fonts');
  });

  function tick() {
    var now = performance.now(), passed = now - start, dt = Math.min(100, now - last);
    last = now;
    var ready = (loaded >= 100 && passed > MIN - 350) || (passed > MAX && document.querySelector('.honey-stage, .shop-hero'));
    // (On a very slow line it waits for the store itself to be there, so it never opens on an empty page.)
    // Between the real steps the count creeps on, so it never looks stuck.
    var goal = ready ? 100 : Math.min(96, Math.max(loaded, 90 * (1 - Math.exp(-passed / 1800))));
    shown = Math.max(shown, Math.min(goal, shown + (goal - shown) * dt / (ready ? 70 : 220) + (ready ? dt * 0.08 : 0)));
    var n = Math.floor(shown + 0.01);
    bar.style.transform = 'scaleX(' + shown / 100 + ')';
    label.textContent = n + '%';
    splash.setAttribute('aria-valuenow', n);
    if (n < 100) return void setTimeout(tick, 16);
    splash.classList.add('is-done');
    window.dispatchEvent(new Event('naqaa:splash-done'));
    setTimeout(function () { splash.remove(); }, 400);
  }
  tick();
})();
