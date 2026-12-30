// Real, photo-wrapped jars on the shop's wooden turntable.
import {
  CanvasTexture, CircleGeometry, Color, CylinderGeometry, Group, Mesh, MeshBasicMaterial, NoToneMapping,
  PerspectiveCamera, PlaneGeometry, Raycaster, RepeatWrapping, Scene, SRGBColorSpace, Texture,
  TextureLoader, Vector2, Vector3, WebGLRenderer,
} from 'three';
import { jarSurface, modestDevice, renderQuality, saveData } from './jar-geometry';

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

function buildJar(model: Model, wrap: Texture, top: Texture | null, anisotropy: number) {
  const { lathe, overlay, widest, topRadius } = jarSurface(model, !!top, false);
  const group = new Group();
  const body = new Mesh(lathe, new MeshBasicMaterial({ map: wrap }));
  const tinted = [body.material];
  group.add(body);
  if (top && overlay) {
    top.colorSpace = SRGBColorSpace;
    const cover = new Mesh(overlay, new MeshBasicMaterial({
      map: top, vertexColors: true, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    }));
    tinted.push(cover.material);
    group.add(cover);
  }
  const lidGeometry = new CircleGeometry(topRadius, 64);
  if (top) {
    const fraction = Math.min(1, topRadius / widest);
    const uv = lidGeometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) * fraction, 0.5 + (uv.getY(i) - 0.5) * fraction);
  }
  const lid = new Mesh(lidGeometry, new MeshBasicMaterial(top ? { map: top } : { color: 0xf3efe7 }));
  lid.rotation.x = -Math.PI / 2;
  lid.position.y = 2 - 0.001;
  tinted.push(lid.material);
  group.add(lid);

  // The lid is tiny at this angle. Upgrade only the label and keep the small original for eviction.
  const label = (texture: Texture = wrap) => {
    texture.colorSpace = SRGBColorSpace;
    texture.wrapS = RepeatWrapping;
    texture.anisotropy = anisotropy;
    body.material.map = texture;
  };
  label();
  return { group, tinted, widest, label, wrap, hits: [body, lid] };
}

export async function mountCarousel(
  stage: HTMLElement, items: CarouselItem[], onFront: (index: number) => void, onSelect: (index: number) => void,
): Promise<Carousel | null> {
  // A returning visitor's browser may still hold a list from before a honey was added: then it is asked for afresh.
  const list = (cache: RequestCache): Promise<Record<string, Model>> => fetch('/models/models.json', { cache }).then(response => response.json());
  let models = await list('default');
  if (items.some(({ id }) => !models[id])) models = await list('reload');
  if (!stage.isConnected) return null;
  const canvas = document.createElement('canvas');
  canvas.className = 'hc-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true });
  } catch {
    return null;
  }
  const quality = renderQuality(renderer, 1.5);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NoToneMapping;
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const loader = new TextureLoader();
  const anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const load = (url: string) => loader.loadAsync(url).catch(() => null);
  // Fetch concurrently, build one at a time below so input can run between meshes.
  const pictures = items.map(({ id }) => Promise.all([
    load(`/models/lite/${id}-wrap.webp`), models[id]?.top ? load(`/models/lite/${id}-top.webp`) : null,
  ]));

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
  const jars: ReturnType<typeof buildJar>[] = [];
  const hd = new Map<number, Texture>();
  const pending = new Set<number>();
  let gone = false;
  const dispose = () => {
    gone = true;
    const maps = new Set<Texture>([shadow, ...hd.values(), ...jars.map(jar => jar.wrap)]);
    scene.traverse(obj => {
      if (!(obj instanceof Mesh)) return;
      obj.geometry.dispose();
      const materials = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const material of materials) {
        if (material.map) maps.add(material.map);
        material.dispose();
      }
    });
    maps.forEach(texture => texture.dispose());
    renderer.dispose();
    canvas.remove();
  };

  for (let index = 0; index < count; index++) {
    const [wrap, top] = await pictures[index];
    const item = items[index], model = models[item.id];
    if (!wrap || !model || !stage.isConnected) { dispose(); return null; }
    const jar = buildJar(model, wrap, top, anisotropy);
    const holder = new Group();
    const angle = index * stepAngle;
    holder.position.set(Math.sin(angle) * radius, 0, Math.cos(angle) * radius);
    holder.rotation.y = angle;
    jar.group.scale.setScalar(item.scale);
    const floor = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: shadow, transparent: true, depthWrite: false }));
    floor.scale.setScalar(jar.widest * 3 * item.scale);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = 0.002;
    holder.add(floor, jar.group);
    ring.add(holder);
    jars.push(jar);
    renderer.initTexture(wrap);
    if (top) renderer.initTexture(top);
    if (index % 2 === 1) await new Promise(resolve => window.setTimeout(resolve, 0));
  }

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
  const behind = new Color();
  const indexAt = (angle: number) => ((Math.round(-angle / stepAngle) % count) + count) % count;
  let rotation = 0, target = 0, from = 0, started = 0, duration = 0;
  let frame = 0, idle = 0, upgrade = 0, front = 0;
  let visible = true, opening = false, ready = false, announced = false;
  let pointer: number | null = null, startX = 0, dragged = false;

  function draw(now: number) {
    frame = 0;
    if (gone || !visible || document.hidden) return;
    if (duration) {
      // Let the browser lay out the catalog behind the fading splash before timing the opening lap.
      if (!started) started = now;
      const progress = clamp01((now - started) / duration);
      rotation = from + (target - from) * (opening ? easeInOut(progress) : easeOut(progress));
      if (progress === 1) {
        duration = 0;
        if (opening) rotation = target = 0;
        opening = false;
        settled();
      }
      quality(now);
    }
    ring.rotation.y = rotation;
    jars.forEach((jar, index) => {
      const facing = Math.cos(index * stepAngle + rotation);
      const holder = jar.group.parent!;
      holder.visible = facing > -0.75;
      if (!holder.visible) return;
      behind.setScalar(0.32 + 0.68 * Math.pow((facing + 1) / 2, 1.6));
      jar.tinted.forEach(material => material.color.copy(behind));
    });
    const index = indexAt(rotation);
    if (front !== index) { front = index; onFront(index); }
    renderer.render(scene, camera);
    if (duration) requestDraw();
  }
  function requestDraw() {
    if (!gone && visible && !document.hidden && !frame) frame = requestAnimationFrame(draw);
  }

  // Bound GPU memory even after a full lap. Keep the front and a couple of recent labels.
  async function sharpen() {
    const index = indexAt(rotation);
    const cached = hd.get(index);
    if (cached) { hd.delete(index); hd.set(index, cached); }
    else if (!saveData && !pending.has(index)) {
      pending.add(index);
      const wrap = await load(`/models/hd/${items[index].id}-wrap.webp`);
      pending.delete(index);
      if (gone || !visible || document.hidden || indexAt(rotation) !== index) { wrap?.dispose(); return; }
      if (wrap) {
        jars[index].label(wrap);
        hd.set(index, wrap);
        if (hd.size > (modestDevice ? 2 : 3)) {
          const first = hd.keys().next().value!;
          jars[first].label();
          hd.get(first)!.dispose();
          hd.delete(first);
        }
        requestDraw();
      }
    }
    if (!announced) {
      announced = true;
      window.dispatchEvent(new Event('naqaa:jars-sharp'));
    }
  }

  // No continuous rendering between turns, below the fold, or in a background tab.
  function clearTimers() {
    window.clearTimeout(idle);
    window.clearTimeout(upgrade);
  }
  function settled(delay = 2900) {
    clearTimers();
    if (!ready || gone || !visible || document.hidden || pointer !== null) return;
    upgrade = window.setTimeout(sharpen, 110);
    if (!still) idle = window.setTimeout(() => goTo(target - stepAngle, 820), delay);
  }
  function goTo(angle: number, ms: number, intro = false) {
    clearTimers();
    opening = intro;
    from = rotation;
    target = angle;
    duration = still ? 0 : ms;
    if (!duration) { rotation = target; settled(); }
    started = intro ? 0 : performance.now();
    requestDraw();
  }
  function begin() {
    if (gone || ready) return;
    ready = true;
    if (!still && visible && !document.hidden && pointer === null) goTo(-Math.PI * 2, 2600, true);
    else settled();
  }
  const next = (direction: number) => {
    const base = opening ? Math.round(rotation / stepAngle) * stepAngle : target;
    goTo(base - direction * stepAngle, 520);
  };

  // Freeze the actual visible pose on touch. Pick the mesh under the finger, even during the intro.
  const down = (event: PointerEvent) => {
    if (!event.isPrimary || event.button !== 0) return;
    pointer = event.pointerId;
    startX = event.clientX;
    dragged = opening = false;
    duration = 0;
    target = Math.round(rotation / stepAngle) * stepAngle;
    clearTimers();
    canvas.setPointerCapture(pointer);
  };
  const move = (event: PointerEvent) => {
    if (pointer !== event.pointerId) return;
    const dx = event.clientX - startX;
    if (Math.abs(dx) > 9) dragged = true;
    if (Math.abs(dx) > Math.max(44, canvas.clientWidth * 0.19)) {
      next(dx > 0 ? -1 : 1);
      startX = event.clientX;
    }
  };
  const up = (event: PointerEvent) => {
    if (pointer !== event.pointerId) return;
    pointer = null;
    if (!dragged && event.type === 'pointerup') {
      const box = canvas.getBoundingClientRect();
      const ray = new Raycaster();
      ray.setFromCamera(new Vector2(2 * (event.clientX - box.left) / box.width - 1, 1 - 2 * (event.clientY - box.top) / box.height), camera);
      const hit = ray.intersectObjects(jars.flatMap(jar => jar.group.parent!.visible ? jar.hits : []), false)[0];
      if (hit) {
        const index = jars.findIndex(jar => jar.group === hit.object.parent);
        if (index !== -1) onSelect(index);
      }
    }
    if (!duration && target !== rotation) goTo(target, 280);
    else if (!duration) settled(5000);
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('lostpointercapture', up);
  const visibility = () => {
    clearTimers();
    if (!visible || document.hidden) {
      cancelAnimationFrame(frame);
      frame = 0;
      return;
    }
    requestDraw();
    if (!duration) settled();
  };
  const io = new IntersectionObserver(entries => {
    visible = entries.some(entry => entry.isIntersecting);
    visibility();
  });
  io.observe(stage);
  document.addEventListener('visibilitychange', visibility);
  const resize = new ResizeObserver(() => { fit(); requestDraw(); });
  resize.observe(stage);
  draw(performance.now());
  stage.classList.add('is-3d');
  if (document.querySelector('#splash:not(.is-done)')) window.addEventListener('naqaa:splash-done', begin, { once: true });
  else begin();
  window.dispatchEvent(new Event('naqaa:jar-ready'));
  return {
    next, front: () => front,
    destroy: () => {
      clearTimers();
      cancelAnimationFrame(frame);
      resize.disconnect();
      io.disconnect();
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('naqaa:splash-done', begin);
      dispose();
    },
  };
}
