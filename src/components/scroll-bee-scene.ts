import {
  ACESFilmicToneMapping, Box3, CanvasTexture, Clock, DirectionalLight, DoubleSide, Group, HemisphereLight,
  MathUtils, Mesh, MeshBasicMaterial, NormalBlending, PerspectiveCamera, PlaneGeometry, Scene,
  SRGBColorSpace, Vector3, WebGLRenderer, type MeshStandardMaterial, Texture,
} from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { modestDevice } from '../jar-geometry';


/*
 * A 3D honeybee that lives on the page for the whole visit. It flies on its own: every few seconds it
 * picks another resting spot near the edges of the screen (away from the centre, where the products are),
 * dips mid-flight, turns to face the shopper, and hovers there. When something goes into the cart it
 * flies down to the cart to "deliver" it, then heads back to the edges. On a computer it leans toward
 * the mouse a little, and it darts away if the mouse comes too close.
 */

type Station = { x: number; y: number; yaw: number; pitch: number; roll: number };

// x/y are in viewport units (-1..1, y up). yaw: 0 = facing right, 180 = facing left, 90 = facing the viewer.
const DESKTOP: Station[] = [
  { x: -0.91, y: 0.42, yaw: 30, pitch: 6, roll: -4 },
  { x: 0.91, y: -0.05, yaw: 150, pitch: 10, roll: 6 },
  { x: -0.91, y: -0.4, yaw: 40, pitch: -6, roll: -8 },
  { x: 0.91, y: 0.36, yaw: 140, pitch: 8, roll: 4 },
];
const MOBILE: Station[] = [
  { x: 0.82, y: 0.3, yaw: 150, pitch: 6, roll: -4 },
  { x: -0.82, y: 0.02, yaw: 30, pitch: 10, roll: 6 },
  { x: 0.82, y: -0.42, yaw: 140, pitch: -6, roll: -8 },
  { x: -0.82, y: 0.45, yaw: 40, pitch: 8, roll: 4 },
];
// The bee's own rhythm: it rests this many seconds (random in the range) before flying to another spot.
const REST: [number, number] = [3.5, 6.5];
// Where the cart sits: the floating cart on a computer, the cart tab of the bottom bar on a phone (bottom-left in Arabic).
const cartSpot = (mobile: boolean, rtl: boolean): Station => mobile
  ? { x: rtl ? -0.72 : 0.72, y: -0.74, yaw: rtl ? 200 : -20, pitch: -14, roll: 0 }
  : { x: rtl ? -0.86 : 0.86, y: -0.78, yaw: rtl ? 200 : -20, pitch: -14, roll: 0 };

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpAngle = (a: number, b: number, t: number) => a + ((((b - a + 540) % 360) + 360) % 360 - 180) * t;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

// Never the same spot twice in a row, so every flight crosses the screen.
function nextStation(prev: number, mobile: boolean) {
  const K = mobile ? MOBILE : DESKTOP;
  let i = Math.floor(Math.random() * (K.length - 1));
  if (i >= prev) i += 1;
  return i;
}

function loadWingTexture(url: string) {
  return new Promise<CanvasTexture>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = Math.min(320, img.naturalWidth);
      c.height = Math.round(img.naturalHeight * c.width / img.naturalWidth);
      const ctx = c.getContext('2d', { willReadFrequently: true })!;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      const data = ctx.getImageData(0, 0, c.width, c.height);
      const d = data.data;
      // The wing is photographed on black: turn brightness into transparency, then lift it to a glassy shine.
      for (let i = 0; i < d.length; i += 4) {
        const l = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / 255;
        d[i + 3] = clamp((l - 0.035) * 4.2, 0, 1) * 255;
        d[i] = Math.min(255, d[i] * 1.5 + 34);
        d[i + 1] = Math.min(255, d[i + 1] * 1.5 + 30);
        d[i + 2] = Math.min(255, d[i + 2] * 1.4 + 22);
      }
      ctx.putImageData(data, 0, 0);
      const tex = new CanvasTexture(c);
      tex.colorSpace = SRGBColorSpace;
      resolve(tex);
    };
    img.onerror = reject;
    img.src = url;
  });
}

export function startScrollBee(canvas: HTMLCanvasElement, opts: { modelUrl: string; wingUrl: string; onReady: () => void; onMove?: (x: number, y: number, sizePx: number) => void }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;

  const scene = new Scene();
  // The small bee uses the baked colours and direct light, avoiding a second room render.

  const camera = new PerspectiveCamera(30, 1, 0.1, 100);
  camera.position.set(0, 0, 10);

  // Warm honey-shop light instead of a neutral studio.
  scene.add(new HemisphereLight(0xfff3dc, 0x7a4f17, 2.4));
  const key = new DirectionalLight(0xffe7b8, 2.6); key.position.set(3, 5, 6); scene.add(key);
  const rim = new DirectionalLight(0xffc35c, 2.0); rim.position.set(-5, 2, -4); scene.add(rim);

  const flight = new Group();
  const beeRoot = new Group();
  flight.add(beeRoot);
  scene.add(flight);

  // The canvas is only a small square that travels with the bee (not the whole screen), so the GPU
  // draws a few hundred pixels a frame instead of every pixel on the page. The camera still frames
  // the full window; setViewOffset renders just the square around the bee.
  let box = 0;
  const setBox = (px: number) => {
    const next = Math.max(64, Math.ceil(px / 16) * 16);
    if (next === box) return;
    box = next;
    renderer.setSize(box, box, false);
    canvas.style.width = canvas.style.height = `${box}px`;
  };
  let mobile = innerWidth < 760;
  const bodyPixels = () => mobile ? Math.min(45, innerWidth * 0.105) : Math.min(88, innerHeight * 0.1);
  const resize = () => {
    mobile = innerWidth < 760;
    // Reserve room for the largest wing span once per resize, not during each flap.
    setBox(bodyPixels() * 2.9);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  };
  resize();
  addEventListener('resize', resize);

  const mouse = { x: 0, y: 0, sx: 0, sy: 0 };
  const onPointer = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    mouse.x = (e.clientX / innerWidth) * 2 - 1;
    mouse.y = -((e.clientY / innerHeight) * 2 - 1);
  };
  addEventListener('pointermove', onPointer, { passive: true });

  const flaps: { g: Group; phase: number }[] = [];
  let disposed = false;

  const release = (root: Group) => {
    const textures = new Set<Texture>();
    root.traverse(child => {
      if (!(child instanceof Mesh)) return;
      child.geometry.dispose();
      for (const material of [child.material].flat()) {
        for (const value of Object.values(material)) if (value instanceof Texture) textures.add(value);
        material.dispose();
      }
    });
    textures.forEach(texture => texture.dispose());
  };

  Promise.all([new GLTFLoader().loadAsync(opts.modelUrl), loadWingTexture(opts.wingUrl)]).then(([gltf, wingTex]) => {
    if (disposed) { release(gltf.scene); wingTex.dispose(); return; }
    const model = gltf.scene;
    model.traverse(o => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      m.frustumCulled = false;
      const mat = m.material as MeshStandardMaterial;
      // The source model bakes its colour into a full-strength emissive map, which flattens the lighting.
      mat.emissiveIntensity = 0.38;
    });
    const holder = new Group();
    holder.add(model);
    model.rotation.set(0, Math.PI / 2, 0); // head from +Z to +X
    let box = new Box3().setFromObject(holder);
    const size = box.getSize(new Vector3());
    model.scale.setScalar(1 / Math.max(size.x, size.y, size.z));
    box = new Box3().setFromObject(holder);
    model.position.sub(box.getCenter(new Vector3()));
    box = new Box3().setFromObject(holder);
    beeRoot.add(holder);

    const wingMat = (opacity: number) => new MeshBasicMaterial({ map: wingTex, transparent: true, opacity, side: DoubleSide, depthWrite: false, color: 0xffffff, blending: NormalBlending });
    const wingGeo = (span: number) => {
      const g = new PlaneGeometry(span, (span * 9) / 16);
      g.translate(span / 2 - span * 0.03, 0, 0);
      g.rotateX(-Math.PI / 2);
      g.rotateY(-Math.PI / 2);
      return g;
    };
    const anchor = new Vector3(box.min.x + (box.max.x - box.min.x) * 0.66, box.max.y * 0.86, (box.max.z - box.min.z) * 0.05);
    const wings = [
      { span: 0.72, sweep: -0.42, phase: 0, lift: 0.02 },
      { span: 0.52, sweep: -0.95, phase: -0.5, lift: -0.01 },
    ];
    for (const mirror of [1, -1]) {
      const side = new Group();
      side.position.copy(anchor);
      side.scale.z = mirror;
      for (const w of wings) {
        const sweep = new Group();
        sweep.rotation.y = w.sweep;
        sweep.position.y = w.lift;
        const geo = wingGeo(w.span);
        for (const [offset, opacity] of [[0, 0.95], [0.55, 0.28], [-0.55, 0.28]]) {
          const flap = new Group();
          flap.add(new Mesh(geo, wingMat(opacity)));
          sweep.add(flap);
          flaps.push({ g: flap, phase: w.phase + offset });
        }
        side.add(sweep);
      }
      beeRoot.add(side);
    }
    raf = requestAnimationFrame(frame);
    opts.onReady();
  }).catch(err => console.warn('Scroll bee could not load', err));

  const clock = new Clock();
  const rtl = () => document.documentElement.dir !== 'ltr';
  let spot = 0;
  let from: Station = (mobile ? MOBILE : DESKTOP)[0];
  let to = from;
  let legT = 1; // 0..1 progress of the current flight between two resting spots
  let restLeft = REST[0];
  let delivering = 0; // seconds left at the cart
  const flyTo = (station: Station) => {
    from = { x: cur.x, y: cur.y, yaw: cur.yaw, pitch: cur.pitch, roll: cur.roll };
    to = station;
    legT = 0;
  };
  const onCartAdd = () => { delivering = 1.6; flyTo(cartSpot(mobile, rtl())); };
  addEventListener('naqaa:cart-add', onCartAdd);
  // Shy: if the mouse comes within this distance (viewport units) of a resting bee, it flies off.
  let lastDart = 0;
  const cur = { x: from.x, y: from.y, s: 1, yaw: from.yaw, pitch: from.pitch, roll: from.roll, moving: 0 };
  let raf = 0;

  let lastRender = 0;
  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    // Leave more GPU time for the carousel while hovering. Keep full refresh during flight.
    if (document.hidden || (legT >= 1 && now - lastRender < (modestDevice ? 30 : 15))) return;
    lastRender = now;
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;

    if (legT >= 1) {
      if (delivering > 0) {
        delivering -= dt;
        if (delivering <= 0) { spot = nextStation(spot, mobile); flyTo((mobile ? MOBILE : DESKTOP)[spot]); restLeft = REST[0] + Math.random() * (REST[1] - REST[0]); }
      } else {
        restLeft -= dt;
        const near = Math.hypot(mouse.x - cur.x, mouse.y - cur.y) < 0.22;
        if (restLeft <= 0 || (near && t - lastDart > 1.2)) {
          if (near) lastDart = t;
          spot = nextStation(spot, mobile);
          flyTo((mobile ? MOBILE : DESKTOP)[spot]);
          restLeft = REST[0] + Math.random() * (REST[1] - REST[0]);
        }
      }
    }
    const legSeconds = mobile ? 1.5 : 1.8;
    legT = Math.min(1, legT + dt / legSeconds);
    const e = ease(legT);
    const arc = Math.sin(e * Math.PI);
    const tgt = {
      x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e) - arc * 0.22, s: 1 + arc * 0.12,
      yaw: lerpAngle(from.yaw, to.yaw, e), pitch: lerp(from.pitch, to.pitch, e), roll: lerp(from.roll, to.roll, e),
    };
    const k = 1 - Math.exp(-dt * 6);
    const px = cur.x, py = cur.y;
    cur.x = lerp(cur.x, tgt.x, k); cur.y = lerp(cur.y, tgt.y, k); cur.s = lerp(cur.s, tgt.s, k);
    cur.pitch = lerp(cur.pitch, tgt.pitch, k); cur.roll = lerp(cur.roll, tgt.roll, k);
    cur.yaw = lerpAngle(cur.yaw, tgt.yaw, 1 - Math.exp(-dt * 4));
    cur.moving = lerp(cur.moving, arc, k);
    const vx = dt > 0 ? (cur.x - px) / dt : 0, vy = dt > 0 ? (cur.y - py) / dt : 0;
    const km = 1 - Math.exp(-dt * 2);
    mouse.sx = lerp(mouse.sx, mouse.x, km); mouse.sy = lerp(mouse.sy, mouse.y, km);

    const halfH = Math.tan(MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
    const halfW = halfH * camera.aspect;
    const hover = Math.sin(t * 2.1) * 0.045 + Math.sin(t * 3.7) * 0.015;
    flight.position.set(cur.x * halfW + Math.sin(t * 1.3) * 0.04 + mouse.sx * 0.12, cur.y * halfH + hover * halfH * 0.5 + mouse.sy * 0.08, Math.sin(t * 0.9) * 0.15);
    const size = bodyPixels() * halfH * 2 / innerHeight;
    flight.scale.setScalar(size * cur.s);
    flight.rotation.set(0, -MathUtils.degToRad(cur.yaw + mouse.sx * 12), 0);
    const pitch = cur.pitch - clamp(vy * 22, -28, 28) + Math.sin(t * 2.1 + 1) * 3 + mouse.sy * 6;
    const roll = cur.roll + clamp(vx * 18, -30, 30) + Math.sin(t * 1.7) * 4;
    beeRoot.rotation.set(MathUtils.degToRad(roll), 0, MathUtils.degToRad(pitch), 'YZX');

    const freq = Math.PI * 2 * (17 + cur.moving * 5);
    for (const f of flaps) {
      const a = Math.sin(t * freq + f.phase);
      f.g.rotation.x = -0.25 + a * 0.95;
      f.g.rotation.y = a * 0.18;
    }
    // Screen position (CSS px) of the bee's centre, from the full-window projection.
    const depth = camera.position.z - flight.position.z;
    const halfHAt = Math.tan(MathUtils.degToRad(camera.fov / 2)) * depth;
    const sx = (flight.position.x / (halfHAt * camera.aspect) + 1) / 2 * innerWidth;
    const sy = (1 - flight.position.y / halfHAt) / 2 * innerHeight;
    const beePx = (size * cur.s) / (halfHAt * 2) * innerHeight;
    const x0 = Math.round(sx - box / 2), y0 = Math.round(sy - box / 2);
    camera.setViewOffset(innerWidth, innerHeight, x0, y0, box, box);
    canvas.style.transform = `translate3d(${x0}px, ${y0}px, 0)`;
    renderer.render(scene, camera);
    // Lets the page keep its close button beside the bee.
    opts.onMove?.(sx, sy, beePx);
  };

  return () => {
    disposed = true;
    cancelAnimationFrame(raf);
    removeEventListener('resize', resize);
    removeEventListener('pointermove', onPointer);
    removeEventListener('naqaa:cart-add', onCartAdd);
    release(beeRoot);
    renderer.dispose();
  };
}
