// A real 3D jar built from the product photos: the jar's outline spun into a lathe, wrapped in a texture made
// from the front and back photos, with the top-view photo on the lid. Drag to turn it any way, pinch or scroll to zoom.
import {
  AdditiveBlending, CanvasTexture, CircleGeometry, Color, DoubleSide, Group, LatheGeometry, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, NoToneMapping, PerspectiveCamera, PlaneGeometry, PMREMGenerator, RepeatWrapping, Scene,
  SRGBColorSpace, Texture, TextureLoader, Vector2, WebGLRenderer,
} from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export type JarModel = {
  height: number;               // outline height in photo pixels
  radius: number;               // widest radius in photo pixels
  profile: [number, number][];  // [radius, height from the bottom] in photo pixels, bottom to top
  wrap: string;                 // texture wrapped all the way round (front of the jar at the left/right edges)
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
  const pmrem = new PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

  const loader = new TextureLoader();
  const [wrap, top] = await Promise.all([loadTexture(loader, model.wrap), model.top ? loadTexture(loader, model.top) : Promise.resolve(null)]);
  wrap.colorSpace = SRGBColorSpace;
  wrap.wrapS = RepeatWrapping;
  wrap.anisotropy = renderer.capabilities.getMaxAnisotropy();

  // Photo pixels -> scene units: the jar is 2 units tall, centred on the origin.
  const scale = 2 / model.height;
  const points = model.profile.map(([r, y]) => new Vector2(Math.max(0.002, r * scale), y * scale - 1));
  const jar = new Group();
  const lathe = new LatheGeometry(points, 128);
  // The photo already carries its own light, so show it as is; alphaTest cuts out gaps like the paper cover's points.
  const body = new Mesh(lathe, new MeshBasicMaterial({ map: wrap, side: DoubleSide, alphaTest: 0.5 }));
  jar.add(body);

  // A thin glassy sheen that moves as the jar turns, so it reads as glass rather than a printed tube.
  // Only on the glass: stop below the lid or paper cover (the widest point in the top part of the outline).
  const upper = points.filter(point => point.y > 0.1);
  const coverEdge = upper.reduce((widest, point) => point.x > widest.x ? point : widest, upper[0]);
  const glass = points.filter(point => point.y < coverEdge.y - 0.12);
  const sheen = new Mesh(new LatheGeometry(glass, 128), new MeshStandardMaterial({ color: 0x000000, roughness: 0.08, metalness: 0, envMapIntensity: 2.4, transparent: true, blending: AdditiveBlending, depthWrite: false }));
  sheen.scale.set(1.004, 1, 1.004);
  jar.add(sheen);

  // Lid: the top-view photo, cropped to the lid's own radius.
  const topRadius = points[points.length - 1].x;
  const lidMaterial = new MeshBasicMaterial({ color: new Color(model.lid ?? '#f3efe7') });
  if (top) {
    top.colorSpace = SRGBColorSpace;
    const fraction = Math.min(1, topRadius / (model.radius * scale));
    top.repeat.set(fraction, fraction);
    top.offset.set((1 - fraction) / 2, (1 - fraction) / 2);
    lidMaterial.map = top;
    lidMaterial.color.set(0xffffff);
  }
  const lid = new Mesh(new CircleGeometry(topRadius, 96), lidMaterial);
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
  const widest = model.radius * scale;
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
}
