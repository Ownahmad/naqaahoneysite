// 360° jar viewer on product pages: four photos (front, side, back, other side) blended while you drag,
// with a slight 3D turn so it reads as one jar rotating. Settles on the nearest real photo.
(() => {
  const viewer = document.querySelector('[data-viewer]');
  if (!viewer) return;
  const stage = viewer.querySelector('.viewer-stage');
  const spin = viewer.querySelector('.viewer-spin');
  const frames = [...spin.querySelectorAll('img')];
  const still = viewer.querySelector('.viewer-still');
  const hint = viewer.querySelector('.viewer-hint');
  const buttons = [...viewer.querySelectorAll('[data-view]')];
  const count = frames.length;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  let angle = 0;      // in frames: 0 = front, 1 = side, ... (wraps at count)
  let velocity = 0;
  let dragging = false;
  let lastX = 0;
  let lastT = 0;
  let raf = 0;
  let touched = false;

  function draw() {
    const a = ((angle % count) + count) % count;
    const i = Math.floor(a);
    const f = a - i;
    const j = (i + 1) % count;
    frames.forEach((img, k) => {
      let opacity = 0, turn = 0;
      if (k === i) { opacity = 1 - smooth(f); turn = -f * 38; }
      else if (k === j) { opacity = smooth(f); turn = (1 - f) * 38; }
      img.style.opacity = opacity.toFixed(3);
      img.style.transform = `rotateY(${turn.toFixed(2)}deg) scaleX(${(1 - Math.abs(turn) / 400).toFixed(3)})`;
      img.style.visibility = opacity > 0.001 ? 'visible' : 'hidden';
    });
  }
  // Crossfade only in the middle of the turn, so two photos overlap as briefly as possible.
  const smooth = t => { const x = Math.min(1, Math.max(0, (t - 0.3) / 0.4)); return x * x * (3 - 2 * x); };

  function tick() {
    raf = 0;
    if (dragging) return;
    if (Math.abs(velocity) > 0.002) {
      angle += velocity;
      velocity *= 0.92;
    } else {
      // settle on the nearest real photo
      const target = Math.round(angle);
      const diff = target - angle;
      if (Math.abs(diff) < 0.002) { angle = target; draw(); return; }
      angle += diff * 0.18;
      velocity = 0;
    }
    draw();
    raf = requestAnimationFrame(tick);
  }
  const run = () => { if (!raf) raf = requestAnimationFrame(tick); };

  const pxPerFrame = () => Math.max(90, stage.clientWidth / 3.2);
  stage.addEventListener('pointerdown', event => {
    if (!still.hidden) return;
    dragging = true; touched = true; hint.hidden = true;
    lastX = event.clientX; lastT = performance.now(); velocity = 0;
    stage.setPointerCapture(event.pointerId);
    stage.classList.add('is-dragging');
  });
  stage.addEventListener('pointermove', event => {
    if (!dragging) return;
    const now = performance.now();
    // RTL page, but dragging right should still turn the jar to the right
    const delta = (lastX - event.clientX) / pxPerFrame();
    angle += delta;
    velocity = delta / Math.max(1, now - lastT) * 16;
    lastX = event.clientX; lastT = now;
    draw();
  });
  const release = () => {
    if (!dragging) return;
    dragging = false;
    stage.classList.remove('is-dragging');
    velocity = Math.max(-0.35, Math.min(0.35, velocity));
    run();
  };
  stage.addEventListener('pointerup', release);
  stage.addEventListener('pointercancel', release);
  stage.addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault(); touched = true; hint.hidden = true;
    angle = Math.round(angle) + (event.key === 'ArrowRight' ? 1 : -1) * (document.dir === 'rtl' ? -1 : 1);
    velocity = 0; draw();
  });

  buttons.forEach(button => button.addEventListener('click', () => {
    buttons.forEach(other => other.setAttribute('aria-pressed', String(other === button)));
    const view = button.dataset.view;
    if (view === 'spin') { still.hidden = true; spin.hidden = false; return; }
    still.src = view; still.hidden = false; spin.hidden = true; hint.hidden = true; touched = true;
  }));

  // Preload the other angles, then show one slow turn so people see it moves.
  draw();
  let loaded = 0;
  frames.forEach(img => {
    const done = () => {
      loaded += 1;
      if (loaded !== count || reduced) return;
      setTimeout(() => {
        if (touched) return;
        const start = performance.now();
        const intro = now => {
          if (touched) return;
          const t = Math.min(1, (now - start) / 2600);
          angle = count * (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
          draw();
          if (t < 1) requestAnimationFrame(intro); else { angle = 0; draw(); }
        };
        requestAnimationFrame(intro);
      }, 600);
    };
    if (img.complete) done(); else { img.addEventListener('load', done, { once: true }); img.addEventListener('error', done, { once: true }); }
  });
})();
