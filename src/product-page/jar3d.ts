// A real 3D jar built from the product photos: the jar's outline spun into a lathe, wrapped in a texture made
// from the front and back photos, with the top-view photo on the lid. Drag to turn it any way, pinch or scroll to zoom.
import {
  CanvasTexture, CircleGeometry, Color, Group, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial,
  NoToneMapping, PerspectiveCamera, PlaneGeometry, RepeatWrapping, Scene,
  SRGBColorSpace, Texture, TextureLoader, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

import { jarSurface, renderQuality, saveData } from '../jar-geometry';

export type JarModel = {
  height: number;               // outline height in photo pixels
  radius: number;               // widest radius in photo pixels
  profile: [number, number][];  // [radius, height from the bottom] in photo pixels, bottom to top
  wrap: string;                 // texture wrapped all the way round (front of the jar at the left/right edges)
  lite?: { wrap: string; top?: string }; // light copies of both pictures, shown until the sharp ones arrive
  top?: string;                 // photo of the jar seen from above
  lid?: string;                 // lid colour when there is no top photo
};

const loadTexture = (loader: TextureLoader, url: string) => new Promise<Texture>((resolve, reject) => loader.load(url, resolve, undefined, reject));

export async function mountJar(stage: HTMLElement, model: JarModel) {
  const canvas = document.createElement('canvas');
  canvas.className = 'jar-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  } catch {
    stage.classList.add('is-static');
    return;
  }
  const quality = renderQuality(renderer);
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NoToneMapping;   // keep the photo's colours exactly

  const scene = new Scene();

  const loader = new TextureLoader();
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  // Both pictures with their colour settings already on them (set before the first upload, or the colours turn pale).
  const loadPair = (from: { wrap: string; top?: string }) => Promise.all([loadTexture(loader, from.wrap), from.top ? loadTexture(loader, from.top) : Promise.resolve(null)]).then(([wrap, top]) => {
    wrap.colorSpace = SRGBColorSpace;
    wrap.wrapS = RepeatWrapping;
    wrap.anisotropy = anisotropy;
    wrap.minFilter = LinearMipmapLinearFilter;
    if (top) top.colorSpace = SRGBColorSpace;
    return [wrap, top] as const;
  });
  // The jar opens with the light copies (~40 KB) and the sharp pictures replace them when they arrive.
  const light = model.lite ? await loadPair(model.lite).catch(() => null) : null;
  const [wrap, top] = light ?? await loadPair(model);

  const { lathe, overlay, topRadius, bottomRadius, widest } = jarSurface(model, !!top, true);
  const jar = new Group();
  jar.add(new Mesh(lathe, new MeshBasicMaterial({ map: wrap })));
  if (overlay && top) {
    const coverMaterial = new MeshBasicMaterial({
      map: top, vertexColors: true, transparent: true, depthWrite: false,
      polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1,
    });
    const cover = new Mesh(overlay, coverMaterial);
    cover.renderOrder = 1;
    jar.add(cover);
  }


  // Lid: the top-view photo, cropped to the lid's own radius.
  const lidMaterial = new MeshBasicMaterial({ color: new Color(model.lid ?? '#f3efe7') });
  const lidShape = new CircleGeometry(topRadius, 96);
  if (top) {
    // the lid disc samples the centre of the same photo, through its own UVs, so the shared texture is not offset
    const fraction = Math.min(1, topRadius / widest);
    const lidUv = lidShape.getAttribute('uv');
    for (let i = 0; i < lidUv.count; i++) lidUv.setXY(i, 0.5 + (lidUv.getX(i) - 0.5) * fraction, 0.5 + (lidUv.getY(i) - 0.5) * fraction);
    lidMaterial.map = top;
    lidMaterial.color.set(0xffffff);
  }
  const lid = new Mesh(lidShape, lidMaterial);
  lid.rotation.x = -Math.PI / 2;
  lid.position.y = 1 - 0.001;
  jar.add(lid);

  const base = new Mesh(new CircleGeometry(bottomRadius, 96), new MeshBasicMaterial({ color: 0x6b3d0c }));
  base.rotation.x = Math.PI / 2;
  base.position.y = -1 + 0.001;
  jar.add(base);

  // Soft contact shadow under the jar.
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = shadowCanvas.height = 128;
  const g = shadowCanvas.getContext('2d')!;
  const gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(60,35,15,0.38)');
  gradient.addColorStop(0.55, 'rgba(60,35,15,0.14)');
  gradient.addColorStop(1, 'rgba(60,35,15,0)');
  g.fillStyle = gradient;
  g.fillRect(0, 0, 128, 128);
  const shadow = new Mesh(new PlaneGeometry(1, 1), new MeshBasicMaterial({ map: new CanvasTexture(shadowCanvas), transparent: true, depthWrite: false }));
  shadow.scale.set(widest * 3.2, widest * 3.2, 1);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = -1.002;
  scene.add(shadow, jar);

  const camera = new PerspectiveCamera(28, 1, 0.1, 50);
  const fit = () => {
    const width = stage.clientWidth, height = stage.clientHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    // keep the whole jar in view whichever way it is turned
    const halfHeight = 1.25, halfWidth = Math.max(widest, topRadius) + 0.25;
    const vFov = (camera.fov * Math.PI) / 360;
    const distance = Math.max(halfHeight / Math.tan(vFov), halfWidth / (Math.tan(vFov) * camera.aspect)) + widest;
    controls.minDistance = distance * 0.55;
    controls.maxDistance = distance * 1.4;
    if (!fitted) { camera.position.set(0, distance * 0.22, distance); fitted = true; }
    camera.updateProjectionMatrix();
  };
  let fitted = false;

  const controls = new OrbitControls(camera, canvas);
  controls.enableDamping = true;
  controls.dampingFactor = 0.08;
  controls.enablePan = false;
  controls.rotateSpeed = 0.9;
  controls.minPolarAngle = 0.08;               // can look almost straight down at the lid
  controls.maxPolarAngle = Math.PI * 0.62;     // a little below the side, never from underneath
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  controls.autoRotate = !still;
  // OrbitControls sets touch-action: none. Hand vertical swipes back to the page.
  canvas.style.touchAction = 'pan-y';
  controls.autoRotateSpeed = 2.2;
  controls.target.set(0, -0.05, 0);

  let visible = true, frame = 0, last = 0;
  function requestDraw() {
    if (visible && !document.hidden && !frame) frame = requestAnimationFrame(draw);
  }
  function draw(now: number) {
    frame = 0;
    if (!visible || document.hidden) return;
    quality(now);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    let scrolling = false;
    if (!still) {
      const y = window.scrollY / 240, x = Math.min(0.18, window.scrollY / 2400);
      const amount = 1 - Math.exp(-5 * dt);
      jar.rotation.y += (y - jar.rotation.y) * amount;
      jar.rotation.x += (x - jar.rotation.x) * amount;
      scrolling = Math.abs(y - jar.rotation.y) > 0.001;
    }
    const moving = controls.update(dt);
    renderer.render(scene, camera);
    if (controls.autoRotate || moving || scrolling) requestDraw();
  }
  let idle: number | undefined;
  const stop = () => {
    controls.autoRotate = false;
    window.clearTimeout(idle);
  };
  const resume = () => {
    window.clearTimeout(idle);
    if (!still) idle = window.setTimeout(() => { controls.autoRotate = true; requestDraw(); }, 7000);
  };
  controls.addEventListener('start', () => {
    stop();
    stage.classList.add('is-touched');
  });
  controls.addEventListener('change', requestDraw);
  controls.addEventListener('end', resume);
  // Native scrolling can end a touch with pointercancel instead of pointerup.
  canvas.addEventListener('pointercancel', () => { stop(); resume(); });
  stage.appendChild(canvas);
  fit();
  new ResizeObserver(() => { fit(); requestDraw(); }).observe(stage);
  new IntersectionObserver(entries => {
    visible = entries.some(entry => entry.isIntersecting);
    requestDraw();
  }).observe(stage);
  document.addEventListener('visibilitychange', requestDraw);
  if (!still) window.addEventListener('scroll', requestDraw, { passive: true });
  requestDraw();
  stage.classList.add('is-3d');

  if (light && !saveData) {
    loadPair(model).then(([sharpWrap, sharpTop]) => {
      jar.traverse(object => {
        const material = (object as Mesh).material as MeshBasicMaterial | undefined;
        if (!material?.map) return;
        if (material.map === wrap) material.map = sharpWrap;
        else if (material.map === top && sharpTop) material.map = sharpTop;
      });
      wrap.dispose();
      if (sharpTop) top?.dispose();
      requestDraw();
    }).catch(() => { /* the light pictures stay */ });
  }
}
