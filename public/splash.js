// Counts the home page's opening screen (#splash in index.html) from 0 to 100%.
// It follows what is really loading: the app, the fonts, every 3D jar and the first honeys' backdrops. Only when all of it
// is there does it reach 100%, go away and let the turntable spin (the owner wants all the waiting behind this count).
(function () {
  var splash = document.getElementById('splash');
  if (!splash) return;
  if (location.pathname !== '/') { splash.remove(); return; } // orders, dashboard and 'not found' open directly
  var bar = splash.querySelector('i'), label = splash.querySelector('b');
  splash.style.animation = 'none'; // the timed fade in index.html is only for when this script does not run
  // First visit: what sits below the top of the page waits, so its pictures do not slow the turntable's files down.
  // (Not when coming back or opening a link to a section: the page must be able to scroll there.)
  var root = document.documentElement, seen = true;
  try { seen = !!sessionStorage.getItem('naqaa-opened'); sessionStorage.setItem('naqaa-opened', '1'); } catch (error) { /* shown at once */ }
  if (!seen && !location.hash) root.classList.add('is-opening');
  var MIN = 600, MAX = 30000; // ms: on a line so slow that this passes, open with what has arrived
  var start = performance.now(), last = start, moved = start, shown = 0, loaded = 0, waiting = {}, scenes = [];
  function part(name, weight) { waiting[name] = weight; }
  function done(name) { if (waiting[name]) { loaded += waiting[name]; delete waiting[name]; moved = performance.now(); } }
  var files = (splash.getAttribute('data-warm') || '').split(' ').filter(Boolean);
  var honeys = files.map(function (url) { return (/lite\/(.+)-wrap\.webp$/.exec(url) || [])[1]; }).filter(Boolean);
  part('app', 20); part('fonts', 5); part('jar', 10);
  // Start on the 3D turntable's files now instead of after the app has run (the list is filled in by the build).
  files.forEach(function (url) {
    part(url, 30 / files.length);
    var link = document.createElement('link'), js = /\.js$/.test(url);
    link.rel = js ? 'modulepreload' : 'preload';
    if (!js) link.as = /\.json$/.test(url) ? 'fetch' : 'image';
    link.crossOrigin = 'anonymous';
    if (/lite\/(?!sidr)/.test(url)) link.fetchPriority = 'low'; // the jars behind the first one
    link.onload = link.onerror = function () { done(url); };
    link.href = url;
    document.head.appendChild(link);
  });
  // The backdrops of the first honeys count too; the others load right after, well before their jar comes to the front
  // (the turntable shows a new honey every 2 s). Same files as src/honey-backdrop.tsx.
  var size = window.matchMedia('(max-width: 899px)').matches ? '-m' : '-1600', FIRST = ['sidr', 'jarjeer', 'marar', 'black-seed'];
  function scene(id, then) {
    var img = new Image();
    if (id !== 'sidr') img.fetchPriority = 'low';
    img.onload = img.onerror = then;
    img.src = '/images/backdrops/' + id + size + '.webp';
    scenes.push(img); // kept, so the browser does not drop them before they are shown
  }
  FIRST.forEach(function (id) {
    part('scene ' + id, 35 / FIRST.length);
    scene(id, function () { done('scene ' + id); });
  });
  function restOfScenes() { honeys.forEach(function (id) { if (FIRST.indexOf(id) < 0) scene(id, null); }); }

  window.addEventListener('naqaa:jar-ready', function () { done('app'); done('jar'); files.forEach(done); }, { once: true });
  document.addEventListener('load', function (event) {
    var el = event.target;
    if (el.classList && el.classList.contains('hb-real')) done('app');
  }, true);
  window.addEventListener('load', function () {
    if (document.fonts) document.fonts.ready.then(function () { done('fonts'); }); else done('fonts');
  });

  function tick() {
    var now = performance.now(), passed = now - start, dt = Math.min(100, now - last);
    last = now;
    var ready = (loaded > 99.9 && passed > MIN - 350) || (passed > MAX && document.querySelector('.honey-stage, .shop-hero')) || passed > MAX * 1.5;
    // (On a very slow line it waits for the store itself to be there, so it never opens on an empty page.)
    // Between the real steps the count creeps on a little, so it never looks stuck.
    var goal = ready ? 100 : Math.min(98, loaded + 12 * (1 - Math.exp(-(now - moved) / 3000)));
    shown = Math.max(shown, Math.min(goal, shown + (goal - shown) * dt / (ready ? 70 : 220) + (ready ? dt * 0.08 : 0)));
    var n = Math.floor(shown + 0.01);
    bar.style.transform = 'scaleX(' + shown / 100 + ')';
    label.setAttribute('data-count', n + '%');
    splash.setAttribute('aria-valuenow', n);
    if (n < 100) return void setTimeout(tick, 16);
    splash.classList.add('is-done');
    root.classList.remove('is-opening');
    restOfScenes();
    window.dispatchEvent(new Event('naqaa:splash-done'));
    setTimeout(function () { splash.remove(); }, 400);
  }
  tick();
})();
