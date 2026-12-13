// Counts the home page's opening screen (#splash in index.html) from 0 to 100%.
// It follows what is really loading: the app, the fonts, every 3D jar and the first backdrop. Only when all of it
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
  var MIN = 600, MAX = 7000;
  var start = performance.now(), last = start, moved = start, shown = 0, loaded = 0, waiting = {};
  function part(name, weight) { waiting[name] = weight; }
  function done(name) { if (waiting[name]) { loaded += waiting[name]; delete waiting[name]; moved = performance.now(); } }
  var files = (splash.getAttribute('data-warm') || '').split(' ').filter(Boolean);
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
  // The page already preloads the correct, versioned first backdrop. Only HoneyBackdrop fetches the rest.
  part('scene', 35);

  window.addEventListener('naqaa:jar-ready', function () {
    done('app'); done('jar'); files.forEach(done);
    if (document.querySelector('.honey-shelf')) done('scene');
    // Reveal the lower catalog under the splash so its layout cannot consume the first turn.
    root.classList.remove('is-opening');
  }, { once: true });
  function sceneReady(event) {
    var el = event.target;
    if (el.classList && el.classList.contains('hb-real')) {
      done('scene');
      document.removeEventListener('load', sceneReady, true);
      document.removeEventListener('error', sceneReady, true);
    }
  }
  document.addEventListener('load', sceneReady, true);
  document.addEventListener('error', sceneReady, true);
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
    requestAnimationFrame(function () {
      window.dispatchEvent(new Event('naqaa:splash-done'));
    });
    setTimeout(function () { splash.remove(); }, 400);
  }
  tick();
})();
