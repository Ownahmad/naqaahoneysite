// A real 3D jar built from the product photos: the jar's outline spun into a lathe, wrapped in a texture made
// from the front and back photos, with the top-view photo on the lid. Drag to turn it any way, pinch or scroll to zoom.
import {
  BufferAttribute, CanvasTexture, CircleGeometry, Color, DoubleSide, Group, LatheGeometry, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial,
  NoToneMapping, PerspectiveCamera, PlaneGeometry, RepeatWrapping, Scene,
  SRGBColorSpace, Texture, TextureLoader, Vector2, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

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
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = NoToneMapping;   // keep the photo's colours exactly

  const scene = new Scene();

  const loader = new TextureLoader();
  const anisotropy = renderer.capabilities.getMaxAnisotropy();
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

  // Photo pixels -> scene units: the jar is 2 units tall, centred on the origin.
  const scale = 2 / model.height;
  const points = model.profile.map(([r, y]) => new Vector2(Math.max(0.002, r * scale), y * scale - 1));
  const jar = new Group();
  const lathe = new LatheGeometry(points, 128);
  // The photos already carry their own light, so they are shown exactly as they are: no extra lighting or shine,
  // so the colours on screen are the photo's colours.
  const body = new Mesh(lathe, new MeshBasicMaterial({ map: wrap, side: DoubleSide }));
  jar.add(body);
  const widest = model.radius * scale;
  const topRadius = points[points.length - 1].x;

  // Seen from above, the jar shows the top-view photo: it is projected straight down onto every part of the jar
  // that faces up (the lid, the paper cover, the shoulders), fading out where the surface turns to the side.
  if (top) {
    const overlay = lathe.clone();
    const position = overlay.getAttribute('position'), normal = overlay.getAttribute('normal');
    const uv = new Float32Array(position.count * 2), colour = new Float32Array(position.count * 4);
    for (let i = 0; i < position.count; i++) {
      uv[i * 2] = 0.5 + position.getX(i) / (2 * widest);
      uv[i * 2 + 1] = 0.5 - position.getZ(i) / (2 * widest);
      // the very top of the lathe closes to a point whose normals are unreliable: always covered there
      const nearTop = position.getY(i) > 0.9 && Math.hypot(position.getX(i), position.getZ(i)) < topRadius * 1.5;
      const up = nearTop ? 1 : Math.min(1, Math.max(0, (normal.getY(i) - 0.35) / 0.4));
      colour.set([1, 1, 1, up * up * (3 - 2 * up)], i * 4);
    }
    overlay.setAttribute('uv', new BufferAttribute(uv, 2));
    overlay.setAttribute('color', new BufferAttribute(colour, 4));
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
  let lidShape = new CircleGeometry(topRadius, 96);
  if (top) {
    // the lid disc samples the centre of the same photo, through its own UVs, so the shared texture is not offset
    const fraction = Math.min(1, topRadius / widest);
    const lidGeometry = new CircleGeometry(topRadius, 96), lidUv = lidGeometry.getAttribute('uv');
    for (let i = 0; i < lidUv.count; i++) lidUv.setXY(i, 0.5 + (lidUv.getX(i) - 0.5) * fraction, 0.5 + (lidUv.getY(i) - 0.5) * fraction);
    lidShape = lidGeometry;
    lidMaterial.map = top;
    lidMaterial.color.set(0xffffff);
  }
  const lid = new Mesh(lidShape, lidMaterial);
  lid.rotation.x = -Math.PI / 2;
  lid.position.y = 1 - 0.001;
  jar.add(lid);

  const base = new Mesh(new CircleGeometry(points[0].x, 96), new MeshBasicMaterial({ color: 0x6b3d0c }));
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
  controls.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches;
  controls.autoRotateSpeed = 2.2;
  controls.target.set(0, -0.05, 0);

  let idle: number | undefined;
  controls.addEventListener('start', () => {
    controls.autoRotate = false;
    stage.classList.add('is-touched');
    window.clearTimeout(idle);
  });
  controls.addEventListener('end', () => {
    window.clearTimeout(idle);
    idle = window.setTimeout(() => { controls.autoRotate = !matchMedia('(prefers-reduced-motion: reduce)').matches; }, 7000);
  });

  stage.appendChild(canvas);
  fit();
  new ResizeObserver(fit).observe(stage);

  let visible = true;
  new IntersectionObserver(entries => { visible = entries.some(entry => entry.isIntersecting); }).observe(stage);
  // Scrolling the page turns the jar too, and tilts it slightly towards the reader.
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  renderer.setAnimationLoop(() => {
    if (!visible || document.hidden) return;
    if (!still) {
      const scroll = window.scrollY;
      jar.rotation.y += (scroll / 240 - jar.rotation.y) * 0.08;
      jar.rotation.x += (Math.min(0.18, scroll / 2400) - jar.rotation.x) * 0.08;
    }
    controls.update();
    renderer.render(scene, camera);
  });
  stage.classList.add('is-3d');

  if (light) {
    loadPair(model).then(([sharpWrap, sharpTop]) => {
      jar.traverse(object => {
        const material = (object as Mesh).material as MeshBasicMaterial | undefined;
        if (!material?.map) return;
        if (material.map === wrap) material.map = sharpWrap;
        else if (material.map === top && sharpTop) material.map = sharpTop;
      });
      wrap.dispose();
      if (sharpTop) top?.dispose();
    }).catch(() => { /* the light pictures stay */ });
  }
}
