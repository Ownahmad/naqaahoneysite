// The home page's 3D opening: the shop's real jars (the same photo-wrapped lathe models as the product pages) stand
// on a turntable. On entry the front jar fills with honey from the bottom up and its lid drops on, then the turntable
// spins once through every honey, its name large behind it, and slows to a stop. After that it moves one jar every two
// seconds; the visitor can swipe it either way. three.js and the textures load only after the page has painted.
import {
  BufferAttribute, CanvasTexture, CircleGeometry, Color, CylinderGeometry, DoubleSide, Group, LatheGeometry, LinearMipmapLinearFilter, Mesh,
  MeshBasicMaterial, NoToneMapping, PerspectiveCamera, Plane, PlaneGeometry, RepeatWrapping, Scene, SRGBColorSpace,
  Texture, TextureLoader, Vector2, Vector3, WebGLRenderer,
} from 'three';

type Model = { height: number; radius: number; profile: [number, number][]; top?: boolean };
export type CarouselItem = { id: string; scale: number };
export type Carousel = { destroy: () => void; next: (direction: number) => void; front: () => number };

const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);
const clamp01 = (t: number) => Math.min(1, Math.max(0, t));

function shadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const g = canvas.getContext('2d')!;
  const gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(0,0,0,0.55)');
  gradient.addColorStop(0.55, 'rgba(0,0,0,0.2)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 128, 128);
  return new CanvasTexture(canvas);
}

/**
 * The turntable the jars stand on: a slice of an old tree trunk, drawn once on a canvas (growth rings and cracks),
 * like the log slices on the shop's honey posters, with a dark bark rim.
 */
function woodSliceTexture() {
  const size = 1024, c = size / 2;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const g = canvas.getContext('2d')!;
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const base = g.createRadialGradient(c, c, 0, c, c, c);
  base.addColorStop(0, '#c99a5c'); base.addColorStop(0.7, '#a8743c'); base.addColorStop(0.93, '#7a4f25'); base.addColorStop(0.95, '#3a2410'); base.addColorStop(1, '#2a190a');
  g.fillStyle = base; g.fillRect(0, 0, size, size);
  // growth rings: slightly wobbly circles, alternating light and dark
  for (let r = 10; r < c * 0.93; r += 6 + rnd() * 9) {
    g.beginPath();
    for (let a = 0; a <= Math.PI * 2 + 0.01; a += 0.05) {
      const wobble = 1 + Math.sin(a * 3 + r * 0.05) * 0.012 + Math.sin(a * 7 + r) * 0.006;
      const x = c + Math.cos(a) * r * wobble, y = c + Math.sin(a) * r * wobble;
      if (a === 0) g.moveTo(x, y); else g.lineTo(x, y);
    }
    g.strokeStyle = rnd() > 0.5 ? `rgba(70,40,15,${0.18 + rnd() * 0.25})` : `rgba(240,200,140,${0.1 + rnd() * 0.15})`;
    g.lineWidth = 1 + rnd() * 2.5;
    g.stroke();
  }
  // a few radial drying cracks
  for (let i = 0; i < 6; i++) {
    const a = rnd() * Math.PI * 2, r0 = c * (0.35 + rnd() * 0.35), r1 = c * 0.93;
    g.beginPath(); g.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
    g.lineTo(c + Math.cos(a + 0.02) * r1, c + Math.sin(a + 0.02) * r1);
    g.strokeStyle = 'rgba(40,22,8,0.55)'; g.lineWidth = 1.5 + rnd() * 2; g.stroke();
  }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function barkTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 512; canvas.height = 32;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#3b2412'; g.fillRect(0, 0, 512, 32);
  for (let x = 0; x < 512; x += 3) { g.fillStyle = `rgba(${90 + (x * 37) % 50},${55 + (x * 13) % 30},25,${0.35 + ((x * 7) % 10) / 25})`; g.fillRect(x, 0, 2, 32); }
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping; texture.repeat.set(6, 1);
  return texture;
}

/** One jar, 2 units tall, standing on y = 0. Returns the parts the opening animates. */
function buildJar(model: Model, wrap: Texture, top: Texture | null, anisotropy: number, clip: Plane[]) {
  wrap.colorSpace = SRGBColorSpace;
  wrap.wrapS = RepeatWrapping;
  wrap.anisotropy = anisotropy;
  wrap.minFilter = LinearMipmapLinearFilter;
  const scale = 2 / model.height;
  // The models carry ~600 outline points; ~200 keep the silhouette smooth at full screen size.
  const step = Math.max(1, Math.floor(model.profile.length / 200));
  const outline = model.profile.filter((_, i) => i % step === 0 || i === model.profile.length - 1);
  const points = outline.map(([r, y]) => new Vector2(Math.max(0.002, r * scale), y * scale));
  const lathe = new LatheGeometry(points, 160);
  const group = new Group();
  const tinted: MeshBasicMaterial[] = [];

  const bodyMaterial = new MeshBasicMaterial({ map: wrap, side: DoubleSide, clippingPlanes: clip });
  tinted.push(bodyMaterial);
  group.add(new Mesh(lathe, bodyMaterial));

  // The empty glass the honey fills: a faint pale shell of the same outline.
  const glass = new Mesh(lathe, new MeshBasicMaterial({ color: 0xfff3dc, transparent: true, opacity: 0, depthWrite: false, side: DoubleSide }));
  group.add(glass);

  const widest = model.radius * scale;
  const topRadius = points[points.length - 1].x;
  const lidGroup = new Group();
  if (top) {
    top.colorSpace = SRGBColorSpace;
    const overlay = lathe.clone();
    const position = overlay.getAttribute('position'), normal = overlay.getAttribute('normal');
    const uv = new Float32Array(position.count * 2), colour = new Float32Array(position.count * 4);
    for (let i = 0; i < position.count; i++) {
      uv[i * 2] = 0.5 + position.getX(i) / (2 * widest);
      uv[i * 2 + 1] = 0.5 - position.getZ(i) / (2 * widest);
      const nearTop = position.getY(i) > 1.9 && Math.hypot(position.getX(i), position.getZ(i)) < topRadius * 1.5;
      const up = nearTop ? 1 : clamp01((normal.getY(i) - 0.35) / 0.4);
      colour.set([1, 1, 1, up * up * (3 - 2 * up)], i * 4);
    }
    overlay.setAttribute('uv', new BufferAttribute(uv, 2));
    overlay.setAttribute('color', new BufferAttribute(colour, 4));
    const coverMaterial = new MeshBasicMaterial({ map: top, vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, clippingPlanes: clip });
    tinted.push(coverMaterial);
    const cover = new Mesh(overlay, coverMaterial);
    cover.renderOrder = 1;
    group.add(cover);
  }
  const fraction = Math.min(1, topRadius / widest);
  const lidGeometry = new CircleGeometry(topRadius, 128);
  if (top) {
    const lidUv = lidGeometry.getAttribute('uv');
    for (let i = 0; i < lidUv.count; i++) lidUv.setXY(i, 0.5 + (lidUv.getX(i) - 0.5) * fraction, 0.5 + (lidUv.getY(i) - 0.5) * fraction);
  }
  const lidMaterial = new MeshBasicMaterial(top ? { map: top } : { color: new Color('#f3efe7') });
  tinted.push(lidMaterial);
  const lid = new Mesh(lidGeometry, lidMaterial);
  lid.rotation.x = -Math.PI / 2;
  lid.position.y = 2 - 0.001;
  lidGroup.add(lid);
  group.add(lidGroup);

  /** Swap the light first pictures for the sharp ones, in place. */
  const sharpen = (sharpWrap: Texture, sharpTop: Texture | null) => {
    sharpWrap.colorSpace = SRGBColorSpace;
    sharpWrap.wrapS = RepeatWrapping;
    sharpWrap.anisotropy = anisotropy;
    sharpWrap.minFilter = LinearMipmapLinearFilter;
    if (sharpTop) sharpTop.colorSpace = SRGBColorSpace;
    tinted.forEach(material => {
      const sharp = material.map === wrap ? sharpWrap : material.map && material.map === top ? sharpTop : null;
      if (!sharp) return;
      material.map = sharp;
    });
    wrap.dispose();
    if (sharpTop) top?.dispose();
  };

  return { group, glass, lidGroup, tinted, widest, sharpen };
}

export async function mountCarousel(stage: HTMLElement, items: CarouselItem[], onFront: (index: number) => void): Promise<Carousel | null> {
  let renderer: WebGLRenderer;
  const canvas = document.createElement('canvas');
  canvas.className = 'hc-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    return null;
  }
  // Desktop renders above the screen's own resolution so the photo labels stay sharp when the jars turn. Phones
  // already have dense screens: there 2x is sharp and much lighter (3x x 1.5 made the phone redraw ~4x the pixels).
  const phone = matchMedia('(max-width: 899px), (pointer: coarse)').matches;
  renderer.setPixelRatio(phone ? Math.min(devicePixelRatio, 2) : Math.min(Math.max(devicePixelRatio, 1) * 1.5, 3));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
  renderer.localClippingEnabled = true;

  const models: Record<string, Model> = await fetch('/models/models.json').then(response => response.json());
  const loader = new TextureLoader();
  const load = (url: string) => new Promise<Texture | null>(resolve => loader.load(url, resolve, undefined, () => resolve(null)));
  const anisotropy = renderer.capabilities.getMaxAnisotropy();

  const scene = new Scene();
  const ring = new Group();
  scene.add(ring);
  const count = items.length;
  const stepAngle = (Math.PI * 2) / count;
  const radius = 3.1;
  const shadow = shadowTexture();
  // The turntable: a solid round slice of wood under the ring of jars; it turns with them. The camera looks down on it
  // a little and keeps all of it in frame (see fit()), so its round edge never meets the canvas edge in a straight line.
  const tableRadius = radius + 0.72, tableHeight = 0.2;
  const table = new Mesh(
    new CylinderGeometry(tableRadius, tableRadius * 0.97, tableHeight, 128, 1, false),
    [new MeshBasicMaterial({ map: barkTexture() }), new MeshBasicMaterial({ map: woodSliceTexture() }), new MeshBasicMaterial({ color: 0x24150a })],
  );
  table.position.y = -tableHeight / 2;
  ring.add(table);
  // The front jar fills from the bottom: a clipping plane that rises through it.
  const fillPlane = new Plane(new Vector3(0, -1, 0), 0);

  type Slot = { holder: Group; tinted: MeshBasicMaterial[]; glass?: Mesh; lidGroup?: Group; sharpen?: (wrap: Texture, top: Texture | null) => void };
  const slots: Slot[] = items.map((_, index) => {
    const holder = new Group();
    const angle = index * stepAngle;
    holder.position.set(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
    holder.rotation.y = angle;
    ring.add(holder);
    return { holder, tinted: [] };
  });

  // Draw only when something moved or arrived, so the phone rests between turns.
  let dirty = true;
  const addJar = async (index: number, clip: Plane[]) => {
    const item = items[index], model = models[item.id];
    if (!model) return;
    const [wrap, top] = await Promise.all([load(`/models/lite/${item.id}-wrap.webp`), model.top ? load(`/models/lite/${item.id}-top.webp`) : Promise.resolve(null)]);
    if (!wrap) return;
    const jar = buildJar(model, wrap, top, anisotropy, clip);
    jar.group.scale.setScalar(item.scale);
    const floor = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false }));
    floor.scale.set(jar.widest * 3 * item.scale, jar.widest * 3 * item.scale, 1);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.002;
    slots[index].holder.add(floor, jar.group);
    Object.assign(slots[index], { tinted: jar.tinted, glass: jar.glass, lidGroup: jar.lidGroup, sharpen: jar.sharpen });
    dirty = true;
  };
  // The jars open with light pictures (~20 KB each) so the whole turntable shows at once; the sharp ones replace them
  // afterwards, one jar at a time in the order they come to the front.
  let gone = false;
  const sharpenJar = async (index: number) => {
    const id = items[index].id;
    const [wrap, top] = await Promise.all([load(`/models/hd/${id}-wrap.webp`), models[id]?.top ? load(`/models/hd/${id}-top.webp`) : Promise.resolve(null)]);
    if (gone || !wrap) return;
    // sharpen() sets the colour space, so it must come before the upload: uploaded first, the colours turn pale.
    slots[index].sharpen?.(wrap, top);
    renderer.initTexture(wrap);
    if (top) renderer.initTexture(top);
    dirty = true;
  };

  // All jars load at once (the front one is awaited so something shows), so the opening spin can start as soon as possible.
  const front = addJar(0, [fillPlane]);
  const rest = Promise.all([front, ...items.slice(1).map((_, i) => addJar(i + 1, []))]);
  await front;

  const camera = new PerspectiveCamera(30, 1, 0.1, 60);
  const look = new Vector3(0, 0.9, radius - 0.2);
  const fit = () => {
    const width = stage.clientWidth, height = stage.clientHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // Keep the front jar large, looking down on the wooden turntable a little. Then step back only as far as needed
    // for the whole front of the table and the top of the front jar to stay inside the canvas (no straight cut-off line).
    let distance = 1.04 / Math.tan((camera.fov * Math.PI) / 360) / Math.min(1, camera.aspect * 1.25);
    const tableFront = new Vector3(), jarTop = new Vector3();
    for (let tries = 0; tries < 30; tries++) {
      camera.position.set(0, 1.05 + distance * 0.32, radius + distance);
      camera.lookAt(look);
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      tableFront.set(0, -tableHeight, tableRadius).project(camera);
      jarTop.set(0, 2.1, radius).project(camera);
      if (tableFront.y > -0.96 && jarTop.y < 0.96) break;
      distance *= 1.03;
    }
  };
  stage.appendChild(canvas);
  fit();
  // The opening screen (public/splash.js) waits for all the jars; the opening spin waits for the screen to go.
  const splashGone = document.querySelector('#splash:not(.is-done)') /* fading out counts as gone: its event has already fired */
    ? new Promise<void>(resolve => { window.addEventListener('naqaa:splash-done', () => resolve(), { once: true }); window.setTimeout(resolve, 60000); })
    : Promise.resolve();
  // The screen goes when every jar is there, so the spin starts at once. (Only if the screen gave up waiting on a very
  // slow line can jars be missing: then skip the spin after a while rather than leave the jar standing still.)
  const opening = splashGone.then(() => Promise.race([rest.then(() => true), new Promise<boolean>(resolve => window.setTimeout(() => resolve(false), 6000))]));
  void opening.then(() => rest).then(() => new Promise(resolve => window.setTimeout(resolve, 3000))).then(async () => { // after the spin, so it stays smooth
    for (let index = 0; index < count && !gone; index++) await sharpenJar(index);
    window.dispatchEvent(new Event('naqaa:jars-sharp'));
  });
  void rest.then(() => {
    // Draw every jar once behind the opening screen: all pictures and shapes are on the graphics chip before the spin.
    if (!gone) {
      slots.forEach(slot => { slot.holder.visible = true; slot.tinted.forEach(material => { if (material.map) renderer.initTexture(material.map); }); });
      renderer.render(scene, camera);
      dirty = true;
    }
    window.dispatchEvent(new Event('naqaa:jar-ready'));
  });
  const resize = new ResizeObserver(() => { fit(); dirty = true; });
  resize.observe(stage);

  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Timeline: a quick fill (0.45 s) and lid (0.25 s), then one fast turn of the whole turntable (2.6 s), then idle steps.
  const FILL = 450, LID = 260, SPIN = 2600;
  // After the opening spin the turntable moves on one honey every 2 s (0.9 s turning, then a short pause).
  const IDLE_STEP = 2000;
  // The old opening (the front jar filling up, then its lid dropping on) is off: the owner wants the spin at once.
  const FILL_INTRO = false;
  let start = performance.now();
  let phase: 'fill' | 'spin' | 'idle' = still ? 'idle' : 'fill';
  let rotation = 0, from = 0, to = 0, moveStart = 0, moveLength = 900;
  let lastFront = -1, nextIdle = 0;
  const glassOf = slots[0].glass?.material as MeshBasicMaterial | undefined;
  if (still) { fillPlane.constant = 10; slots[0].lidGroup?.position.set(0, 0, 0); }

  const goTo = (target: number, length: number) => { from = rotation; to = target; moveStart = performance.now(); moveLength = length; };
  const next = (direction: number) => {
    if (phase !== 'idle') return;
    const target = Math.round(to / stepAngle) * stepAngle - direction * stepAngle;
    goTo(target, 750);
    nextIdle = performance.now() + 3500;
  };

  // Swipe the turntable.
  let dragX: number | null = null, dragged = false;
  // Any touch holds the turntable still for a while, so the jar under the finger stays the one that opens.
  const down = (event: PointerEvent) => { dragX = event.clientX; dragged = false; nextIdle = performance.now() + 6000; };
  const move = (event: PointerEvent) => {
    if (dragX === null) return;
    const dx = event.clientX - dragX;
    if (Math.abs(dx) > 40) { next(dx > 0 ? -1 : 1); dragX = event.clientX; dragged = true; }
  };
  const up = () => { dragX = null; };
  canvas.addEventListener('pointerdown', down);
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', up);
  canvas.addEventListener('click', event => { if (dragged) event.stopImmediatePropagation(); }, true);

  let visible = true;
  const io = new IntersectionObserver(entries => { visible = entries.some(entry => entry.isIntersecting); });
  io.observe(stage);
  const behind = new Color();

  renderer.setAnimationLoop(now => {
    if (!visible || document.hidden) { start += 16; return; }
    const t = now - start;
    if (phase === 'fill' && !FILL_INTRO) {
      // The turntable starts turning the moment it appears: the jar is shown full with its lid on.
      fillPlane.constant = 10;
      if (glassOf) glassOf.opacity = 0;
      slots[0].lidGroup?.position.set(0, 0, 0);
      slots[0].lidGroup?.scale.setScalar(1);
      phase = 'spin';
      void opening.then(loaded => { if (loaded) goTo(-Math.PI * 2, SPIN); else { phase = 'idle'; nextIdle = performance.now() + IDLE_STEP; } });
    }
    if (phase === 'fill') {
      const fill = easeInOut(clamp01(t / FILL));
      fillPlane.constant = fill * 2.02;
      if (glassOf) glassOf.opacity = 0.16 * (1 - clamp01((t - FILL) / 300)) * clamp01(t / 150);
      const drop = easeOut(clamp01((t - FILL + 120) / LID));
      slots[0].lidGroup?.position.set(0, (1 - drop) * 0.7, 0);
      slots[0].lidGroup?.scale.setScalar(t > FILL - 120 ? 1 : 0.001);
      if (t > FILL + LID + 40) {
        phase = 'spin';
        void opening.then(loaded => { if (loaded) goTo(-Math.PI * 2, SPIN); else { phase = 'idle'; nextIdle = performance.now() + IDLE_STEP; } });
      }
    }
    if (moveLength && (phase === 'spin' || phase === 'idle')) {
      const k = clamp01((now - moveStart) / moveLength);
      rotation = from + (to - from) * (phase === 'spin' ? easeInOut(k) : easeOut(k));
      if (phase === 'spin' && k >= 1 && to !== 0) { phase = 'idle'; rotation = to = from = 0; nextIdle = now + IDLE_STEP; }
    }
    if (phase === 'idle' && !still && now > nextIdle) {
      // only turn to a jar whose pictures have arrived (on a slow phone the later ones may still be loading)
      const target = Math.round(to / stepAngle) * stepAngle - stepAngle;
      const index = ((Math.round(-target / stepAngle) % count) + count) % count;
      if (slots[index].tinted.length) goTo(target, 900);
      nextIdle = now + IDLE_STEP;
    }
    if (phase === 'idle' && !dirty && rotation === ring.rotation.y) return;
    dirty = phase !== 'idle';
    ring.rotation.y = rotation;
    // Jars turned away from the camera dim, as if further from the shop light.
    slots.forEach((slot, index) => {
      const facing = Math.cos(index * stepAngle + rotation);
      behind.setScalar(0.32 + 0.68 * Math.pow((facing + 1) / 2, 1.6));
      slot.tinted.forEach(material => material.color.copy(behind));
      slot.holder.visible = facing > -0.75;
    });
    const front = ((Math.round(-rotation / stepAngle) % count) + count) % count;
    if (front !== lastFront) { lastFront = front; onFront(front); }
    renderer.render(scene, camera);
  });
  stage.classList.add('is-3d');

  return {
    next,
    // the jar facing the reader right now (where the turntable is heading if it is mid-turn)
    front: () => ((Math.round(-to / stepAngle) % count) + count) % count,
    destroy: () => {
      gone = true;
      renderer.setAnimationLoop(null);
      resize.disconnect();
      io.disconnect();
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      renderer.dispose();
      canvas.remove();
    },
  };
}
